//! READ-ONLY EventKit access (phase 5). This module only QUERIES system calendars and
//! reminders; no save/remove/import API exists here by design (PRD R03/R05: 不创建、
//! 不修改、不删除系统日历与提醒事项).
//!
//! EventKit must run on the main thread (it touches NSRunLoop-backed machinery), so
//! every command body hops through `run_on_main_thread` with a channel. Authorization
//! uses the modern `requestFullAccessTo*` selectors (macOS 14+); status is checked
//! first so already-granted/denied cases never prompt.
#![allow(clippy::too_many_lines)]

use serde_json::{json, Value};

#[cfg(target_os = "macos")]
mod imp {
    use serde_json::{json, Value};

    use objc2::rc::Retained;
    use objc2::runtime::Bool as ObjcBool;
    use objc2_event_kit::{
        EKAuthorizationStatus, EKEntityType, EKEvent, EKEventStore, EKReminder,
    };
    use objc2_foundation::NSDate;

    /// The EventKit work happens on the main thread; Tauri commands run off-main, so
    /// the closure posts back through this channel.
    fn on_main<T: Send + 'static>(app: &tauri::AppHandle, work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
        let (tx, rx) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(work());
        })
        .map_err(|e| format!("main thread dispatch failed: {e}"))?;
        rx.recv().map_err(|e| format!("main thread reply lost: {e}"))
    }

    /// Ensures read access for `entity`; prompts once when status is NotDetermined.
    /// Returns "available" / "unauthorized".
    fn ensure_access(app: &tauri::AppHandle, entity: EKEntityType) -> Result<&'static str, String> {
        on_main(app, move || {
            let store = unsafe { EKEventStore::new() };
            let status = unsafe { EKEventStore::authorizationStatusForEntityType(entity) };
            if status == EKAuthorizationStatus::FullAccess {
                return "available";
            }
            if status != EKAuthorizationStatus::NotDetermined {
                return "unauthorized";
            }
            let (tx, rx) = std::sync::mpsc::channel::<bool>();
            let completion = block2::RcBlock::new(move |granted: ObjcBool, _error: *mut objc2_foundation::NSError| {
                let _ = tx.send(granted.as_bool());
            });
            // The system keeps the completion block for its own lifetime; hand over the
            // raw pointer (one-shot request, the channel receives the answer).
            let raw_completion = block2::RcBlock::into_raw(completion);
            unsafe {
                if entity == EKEntityType::Event {
                    store.requestFullAccessToEventsWithCompletion(raw_completion);
                } else {
                    store.requestFullAccessToRemindersWithCompletion(raw_completion);
                }
            }
            let granted = rx
                .recv_timeout(std::time::Duration::from_secs(120))
                .unwrap_or(false);
            if granted {
                "available"
            } else {
                "unauthorized"
            }
        })
    }

    fn event_to_json(event: &EKEvent) -> Value {
        let title = unsafe { event.title() };
        let start = unsafe { event.startDate() };
        let end = unsafe { event.endDate() };
        json!({
            "id": unsafe { event.eventIdentifier() }
                .map(|id| id.to_string())
                .unwrap_or_default(),
            "title": title.to_string(),
            "start": start.timeIntervalSince1970() * 1000.0,
            "end": end.timeIntervalSince1970() * 1000.0,
            "isAllDay": unsafe { event.isAllDay() },
        })
    }

    pub fn availability(app: &tauri::AppHandle) -> Result<String, String> {
        Ok(ensure_access(app, EKEntityType::Event)?.to_string())
    }

    pub fn list_events(app: &tauri::AppHandle, start: f64, end: f64) -> Result<Vec<Value>, String> {
        if ensure_access(app, EKEntityType::Event)? != "available" {
            return Ok(vec![]);
        }
        on_main(app, move || {
            let store = unsafe { EKEventStore::new() };
            let start_date = NSDate::dateWithTimeIntervalSince1970(start / 1000.0);
            let end_date = NSDate::dateWithTimeIntervalSince1970(end / 1000.0);
            let predicate =
                unsafe { store.predicateForEventsWithStartDate_endDate_calendars(&start_date, &end_date, None) };
            let events = unsafe { store.eventsMatchingPredicate(&predicate) };
            let mut out = Vec::with_capacity(events.len());
            for event in events.iter() {
                out.push(event_to_json(&event));
            }
            out
        })
    }

    fn reminder_to_json(reminder: &EKReminder) -> Value {
        let title = unsafe { reminder.title() };
        let due: Option<Retained<NSDate>> = unsafe { reminder.dueDateComponents() }
            .and_then(|components| components.date());
        // NSDateComponents.date() carries the wall-clock due time; a reminder with a
        // date-only due reports local midnight. Use the UTC day fraction as a cheap
        // "has time" heuristic (date-only reminders round-trip at exact midnight).
        let due_seconds = due
            .as_ref()
            .map(|date| date.timeIntervalSince1970());
        // Date-only reminders round-trip at exact UTC midnight; anything else carries a
        // wall-clock time.
        let has_time = due_seconds
            .map(|interval| interval.rem_euclid(86_400.0).abs() > f64::EPSILON)
            .unwrap_or(false);
        let due_ms: Option<f64> = due_seconds.map(|interval| interval * 1000.0);
        let list_title = unsafe { reminder.calendar() }
            .map(|calendar| unsafe { calendar.title() }.to_string());
        json!({
            "id": unsafe { reminder.calendarItemExternalIdentifier() }
                .map(|id| id.to_string())
                .unwrap_or_default(),
            "title": title.to_string(),
            "dueDate": due_ms,
            "dueHasTime": has_time,
            "listTitle": list_title,
        })
    }

    pub fn list_reminders(app: &tauri::AppHandle, limit: usize) -> Result<Vec<Value>, String> {
        if ensure_access(app, EKEntityType::Reminder)? != "available" {
            return Ok(vec![]);
        }
        on_main(app, move || {
            let store = unsafe { EKEventStore::new() };
            let predicate = unsafe { store.predicateForRemindersInCalendars(None) };
            let (tx, rx) = std::sync::mpsc::channel::<Vec<Value>>();
            let completion = block2::RcBlock::new(move |reminders: *mut objc2_foundation::NSArray<EKReminder>| {
                // Safety: EventKit hands back a valid, retained array pointer (possibly null).
                // The completion's array is nullable; from_raw reflects that.
                let array: Option<Retained<objc2_foundation::NSArray<EKReminder>>> =
                    unsafe { Retained::from_raw(reminders) };
                let Some(array) = array else {
                    let _ = tx.send(Vec::new());
                    return;
                };
                let mut items = Vec::with_capacity(array.count() as usize);
                for reminder in array.iter() {
                    items.push(reminder_to_json(&reminder));
                }
                std::mem::forget(array);
                let _ = tx.send(items);
            });
            unsafe { store.fetchRemindersMatchingPredicate_completion(&predicate, &completion) };
            let mut reminders = rx
                .recv_timeout(std::time::Duration::from_secs(30))
                .map_err(|_| "提醒事项读取超时".to_string())?;
            reminders.truncate(limit);
            Ok(reminders)
        })
        .and_then(|inner| inner)
    }
}

#[cfg(target_os = "macos")]
use imp as platform_impl;

#[cfg(not(target_os = "macos"))]
mod platform_impl {
    pub fn availability(_app: &tauri::AppHandle) -> Result<String, String> {
        Ok("unsupported")
    }
    pub fn list_events(_app: &tauri::AppHandle, _start: f64, _end: f64) -> Result<Vec<Value>, String> {
        Ok(vec![])
    }
    pub fn list_reminders(_app: &tauri::AppHandle, _limit: usize) -> Result<Vec<Value>, String> {
        Ok(vec![])
    }
}

#[tauri::command]
pub fn calendar_availability(app: tauri::AppHandle) -> Result<String, String> {
    platform_impl::availability(&app)
}

/// READ-ONLY: events overlapping [start, end] (epoch ms).
#[tauri::command]
pub fn list_calendar_events(
    app: tauri::AppHandle,
    start: f64,
    end: f64,
) -> Result<Value, String> {
    let availability = platform_impl::availability(&app)?;
    if availability != "available" {
        return Ok(json!({ "availability": availability, "events": [] }));
    }
    let events = platform_impl::list_events(&app, start, end)?;
    Ok(json!({ "availability": "available", "events": events }))
}

/// READ-ONLY: up to `limit` incomplete reminders.
#[tauri::command]
pub fn list_reminders(app: tauri::AppHandle, limit: Option<usize>) -> Result<Value, String> {
    let availability = platform_impl::availability(&app)?;
    if availability != "available" {
        return Ok(json!({ "availability": availability, "reminders": [] }));
    }
    let reminders = platform_impl::list_reminders(&app, limit.unwrap_or(200))?;
    Ok(json!({ "availability": "available", "reminders": reminders }))
}
