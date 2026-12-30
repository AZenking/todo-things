use serde_json::{Map, Value as JsonValue};
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex, OnceLock};
use tauri::menu::{MenuBuilder, SubmenuBuilder};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

/// Set once the frontend finished its exit drain and asks for the real quit.
static EXIT_ALLOWED: AtomicBool = AtomicBool::new(false);

/// Set when a close/quit gesture asks the app to exit; the frontend polls this so the
/// exit drain (ARCHITECTURE §4.3) runs before anything is torn down.
static EXIT_REQUESTED: AtomicBool = AtomicBool::new(false);

/// Persisted global-shortcut string for the Quick Entry window. `None` = the default
/// binding is still registered; `Some("")` = the user disabled the shortcut.
static QUICK_ENTRY_SHORTCUT: OnceLock<Mutex<Option<String>>> = OnceLock::new();
const DEFAULT_QUICK_ENTRY_SHORTCUT: &str = "CmdOrCtrl+Shift+Space";

/// Native-menu / global-shortcut / deep-link commands for the frontend, drained by the
/// polled `poll_app_commands` (the same pattern as the exit flag — Rust→JS events are
/// not relied on in this WebView).
static COMMAND_QUEUE: LazyLock<Mutex<VecDeque<JsonValue>>> = LazyLock::new(Mutex::default);

fn queue_command(kind: &str, payload: JsonValue) {
    if let Ok(mut queue) = COMMAND_QUEUE.lock() {
        queue.push_back(serde_json::json!({ "kind": kind, "payload": payload }));
    }
}

fn quick_entry_shortcut_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("quick-entry-shortcut.txt"))
}

fn load_quick_entry_shortcut(app: &tauri::AppHandle) -> Option<String> {
    let path = quick_entry_shortcut_path(app)?;
    std::fs::read_to_string(path).ok().map(|s| s.trim().to_string())
}

/// Generic SQLite bridge over ONE connection. Every statement — including
/// BEGIN IMMEDIATE / COMMIT / ROLLBACK and the schema DDL — is built by the shared
/// TypeScript storage layer (`packages/storage-sqlite`), which is also what the Node
/// contract tests run. No business SQL lives on this side.
#[derive(Clone)]
pub struct Db(Arc<Mutex<rusqlite::Connection>>);

fn bind_params(stmt: &mut rusqlite::Statement<'_>, params: &[JsonValue]) -> Result<(), rusqlite::Error> {
    for (index, value) in params.iter().enumerate() {
        match value {
            JsonValue::Null => stmt.raw_bind_parameter(index + 1, rusqlite::types::Null)?,
            JsonValue::Number(number) => {
                if let Some(int) = number.as_i64() {
                    stmt.raw_bind_parameter(index + 1, int)?;
                } else {
                    stmt.raw_bind_parameter(index + 1, number.as_f64().unwrap_or_default())?;
                }
            }
            JsonValue::String(text) => stmt.raw_bind_parameter(index + 1, text)?,
            other => {
                return Err(rusqlite::Error::InvalidParameterName(format!(
                    "参数 #{index} 类型不支持: {other}"
                )))
            }
        }
    }
    Ok(())
}

fn columns(stmt: &rusqlite::Statement<'_>) -> Vec<String> {
    stmt.column_names().iter().map(|name| (*name).to_string()).collect()
}

fn row_to_json(row: &rusqlite::Row<'_>, names: &[String]) -> Result<Map<String, JsonValue>, String> {
    let mut object = Map::with_capacity(names.len());
    for (index, name) in names.iter().enumerate() {
        let value = match row.get_ref(index).map_err(|e| e.to_string())? {
            rusqlite::types::ValueRef::Null => JsonValue::Null,
            rusqlite::types::ValueRef::Integer(int) => JsonValue::Number(int.into()),
            rusqlite::types::ValueRef::Real(real) => {
                JsonValue::Number(serde_json::Number::from_f64(real).unwrap_or_else(|| 0.into()))
            }
            rusqlite::types::ValueRef::Text(text) => {
                JsonValue::String(String::from_utf8_lossy(text).into_owned())
            }
            rusqlite::types::ValueRef::Blob(_) => {
                return Err(format!("列 {name} 返回了不支持的 BLOB"))
            }
        };
        object.insert(name.clone(), value);
    }
    Ok(object)
}

#[tauri::command]
async fn sqlite_execute(db: State<'_, Db>, sql: String, params: Vec<JsonValue>) -> Result<u64, String> {
    let db = db.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let guard = db.lock().map_err(|_| "数据库连接忙".to_string())?;
        let mut stmt = guard.prepare(&sql).map_err(|e: rusqlite::Error| e.to_string())?;
        bind_params(&mut stmt, &params).map_err(|e: rusqlite::Error| e.to_string())?;
        stmt.raw_execute()
            .map(|affected| affected as u64)
            .map_err(|e: rusqlite::Error| format!("SQL 执行失败：{e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn sqlite_select(
    db: State<'_, Db>,
    sql: String,
    params: Vec<JsonValue>,
) -> Result<Vec<Map<String, JsonValue>>, String> {
    let db = db.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let guard = db.lock().map_err(|_| "数据库连接忙".to_string())?;
        let mut stmt = guard.prepare(&sql).map_err(|e: rusqlite::Error| e.to_string())?;
        bind_params(&mut stmt, &params).map_err(|e: rusqlite::Error| e.to_string())?;
        let names = columns(&stmt);
        let mut rows = stmt.raw_query();
        let mut result = Vec::new();
        while let Some(row) = rows.next().map_err(|e| format!("SQL 查询失败：{e}"))? {
            result.push(row_to_json(&row, &names)?);
        }
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The frontend calls this after the exit drain (ARCHITECTURE §4.3) so Cmd+Q and the
/// Dock/context-menu quit go through the same drain as the window close button.
#[tauri::command]
fn request_exit(_app: tauri::AppHandle) {
    eprintln!("[exit-drain] request_exit called");
    // The frontend only calls this AFTER the pending-write queue drained, so every
    // committed write is already durable (WAL); a hard exit is safe here and avoids
    // any further event-loop interaction.
    EXIT_ALLOWED.store(true, Ordering::SeqCst);
    std::process::exit(0);
}

/// Polled by the frontend: true once a close/quit gesture asked for the exit. Consumes
/// the flag so the next gesture can request another drain after the user cancels.
#[tauri::command]
fn poll_exit_request() -> bool {
    EXIT_REQUESTED.swap(false, Ordering::SeqCst)
}

/// Drained by the main window: native menu actions, the global Quick Entry shortcut
/// and deep-link URLs arrive here (same polled pattern as the exit flag).
#[tauri::command]
fn poll_app_commands() -> Vec<JsonValue> {
    let mut queue = COMMAND_QUEUE.lock().expect("command queue poisoned");
    let drained = queue.drain(..).collect::<Vec<_>>();
    if !drained.is_empty() {
        eprintln!("[commands] drained {} for the webview", drained.len());
    }
    drained
}

/// Frontend diagnostics pipe: appends to stderr so launched-from-terminal sessions
/// (isolated-HOME verification, `tauri dev`) can show webview-side events.
#[tauri::command]
fn debug_log(message: String) {
    eprintln!("[webview] {message}");
}

/// Shows (creating on first use) and focuses the Quick Entry window.
fn show_quick_entry(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("quick-entry") {
        let _ = window.show();
        let _ = window.center();
        let _ = window.set_focus();
        return
    }
    let _ = tauri::WebviewWindowBuilder::new(
        app,
        "quick-entry",
        tauri::WebviewUrl::App("quick-entry.html".into()),
    )
    .title("快速入口")
    .inner_size(420.0, 230.0)
    .resizable(false)
    .always_on_top(true)
    .decorations(true)
    .skip_taskbar(true)
    .build();
}

#[tauri::command]
fn toggle_quick_entry(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("quick-entry") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
            return
        }
    }
    show_quick_entry(&app);
}

/// The Quick Entry window hides itself on save/cancel/blur; a close gesture only hides
/// so the next shortcut shows it instantly with fresh state.
#[tauri::command]
fn hide_quick_entry(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("quick-entry") {
        let _ = window.hide();
    }
}

/// Called by the Quick Entry window after it persisted the task: the main window is
/// told (via the polled queue) to merge the row, and the small window hides.
#[tauri::command]
fn quick_entry_saved(app: tauri::AppHandle, task: JsonValue) {
    queue_command("import-external-task", task);
    hide_quick_entry(app);
}

/// Registers (or replaces) the global Quick Entry shortcut and persists it for the
/// next launch. An empty string disables the shortcut. Invalid accelerators return an
/// error and the previous binding stays registered.
#[tauri::command]
fn set_global_shortcut(app: tauri::AppHandle, shortcut: String) -> Result<String, String> {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;

    let trimmed = shortcut.trim().to_string();
    // Validate by parsing; an unparseable accelerator must not unregister the old one.
    if !trimmed.is_empty() {
        let _: tauri_plugin_global_shortcut::Shortcut = trimmed
            .parse()
            .map_err(|_| format!("无法识别的快捷键「{trimmed}」，已保留原设置"))?;
    }

    app.global_shortcut().unregister_all().map_err(|e| e.to_string())?;
    let effective = if trimmed.is_empty() {
        String::new()
    } else {
        app.global_shortcut()
            .on_shortcut(trimmed.as_str(), |app, _shortcut, event| {
                if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                    toggle_quick_entry(app.clone());
                }
            })
            .map_err(|e| {
                // Registration failed (system conflict): restore the default if it
                // differs, so the entry point never disappears silently.
                let _ = app.global_shortcut().on_shortcut(DEFAULT_QUICK_ENTRY_SHORTCUT, |app, _s, event| {
                    if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        toggle_quick_entry(app.clone());
                    }
                });
                format!("快捷键「{trimmed}」注册失败（可能与系统冲突）：{e}；已恢复默认")
            })?;
        trimmed
    };

    let persisted = if effective.is_empty() { "".to_string() } else { effective.clone() };
    if let Some(path) = quick_entry_shortcut_path(&app) {
        let _ = std::fs::write(path, persisted);
    }
    Ok(effective)
}

/// The current Quick Entry shortcut for display (persisted value or default).
#[tauri::command]
fn get_quick_entry_shortcut(app: tauri::AppHandle) -> String {
    match load_quick_entry_shortcut(&app) {
        Some(value) if value.is_empty() => String::new(),
        Some(value) => value,
        None => DEFAULT_QUICK_ENTRY_SHORTCUT.to_string(),
    }
}

/// Production export path: the JS-async plugin `save()` hangs in this environment (the
/// panel never displays), so the desktop platform drives the SAME native panel from Rust
/// and writes the file inside the completion callback. Resolves once the user picks a
/// path (true) or cancels (false).
#[tauri::command]
async fn save_text_file_dialog(
    app: tauri::AppHandle,
    filename: String,
    contents: String,
) -> Result<bool, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .set_file_name(&filename)
        .save_file(move |path: Option<tauri_plugin_dialog::FilePath>| {
            let outcome = path.and_then(|p| {
                let target = PathBuf::from(p.to_string());
                std::fs::write(&target, &contents).ok().map(|_| target)
            });
            eprintln!(
                "[exit-drain] save_text_file_dialog callback: written={:?}",
                outcome.as_ref().map(|p| p.as_os_str())
            );
            let _ = tx.send(outcome);
        });
    let result = tauri::async_runtime::spawn_blocking(move || rx.recv().ok().flatten())
        .await
        .map_err(|e| e.to_string())?;
    Ok(result.is_some())
}

/// Production import path: native open panel, file read on the callback thread. Returns
/// None when the user cancels.
#[tauri::command]
async fn pick_text_file_dialog(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel::<Option<String>>();
    app.dialog()
        .file()
        .add_filter("Todo Things 备份", &["json"])
        .pick_file(move |path: Option<tauri_plugin_dialog::FilePath>| {
            let content = path.and_then(|p| std::fs::read_to_string(p.to_string()).ok());
            eprintln!(
                "[exit-drain] pick_text_file_dialog callback: picked={}",
                content.is_some()
            );
            let _ = tx.send(content);
        });
    tauri::async_runtime::spawn_blocking(move || rx.recv().ok().flatten())
        .await
        .map_err(|e| e.to_string())?
        .map_or(Ok(None), |content| Ok(Some(content)))
}

/// One native-menu item row: (id, label, accelerator).
#[cfg(target_os = "macos")]
fn menu_item(app: &tauri::AppHandle, id: &str, label: &str, accelerator: Option<&str>) -> tauri::menu::MenuItem<tauri::Wry> {
    tauri::menu::MenuItem::with_id(app, id, label, true, accelerator)
        .expect("menu item should build")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Single instance MUST be the first plugin: a second launch forwards its argv
        // (deep-link URLs) here and focuses the existing window instead.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            // Forward any todo-things:// URL from the second launch's argv.
            for arg in argv.iter().skip(1) {
                if arg.to_ascii_lowercase().starts_with("todo-things://") {
                    queue_command("deep-link", JsonValue::String(arg.clone()));
                }
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            // Standard macOS menu bar (INTERACTION §5 keyboard map). Menu actions go to
            // the frontend through the polled command queue; menu accelerators are
            // consumed by the system menu, so the webview never double-handles them.
            // The PREDEFINED quit item cannot be used: on macOS it calls NSApp
            // terminate: directly and never fires RunEvent::ExitRequested, which would
            // drop unsaved writes — the custom quit item keeps the exit drain.
            #[cfg(target_os = "macos")]
            {
                
                let file = SubmenuBuilder::new(app, "文件")
                    .item(&menu_item(app.handle(), "menu-new-task", "新建待办", Some("CmdOrCtrl+N")))
                    .item(&menu_item(app.handle(), "menu-new-project", "新建项目", None))
                    .item(&menu_item(app.handle(), "menu-new-area", "新建领域", None))
                    .separator()
                    .item(&menu_item(app.handle(), "menu-quick-entry", "快速入口", Some("CmdOrCtrl+Shift+Space")))
                    .separator()
                    .item(&menu_item(app.handle(), "menu-import-backup", "导入备份…", None))
                    .item(&menu_item(app.handle(), "menu-export-backup", "导出备份…", None))
                    .separator()
                    .close_window()
                    .separator()
                    .item(&menu_item(app.handle(), "quit-app", "退出 Todo Things", Some("CmdOrCtrl+Q")))
                    .build()?;

                let edit = SubmenuBuilder::new(app, "编辑")
                    .undo()
                    .redo()
                    .separator()
                    .cut()
                    .copy()
                    .paste()
                    .select_all()
                    .build()?;

                let display = SubmenuBuilder::new(app, "显示")
                    .item(&menu_item(app.handle(), "view-inbox", "收件箱", Some("CmdOrCtrl+1")))
                    .item(&menu_item(app.handle(), "view-today", "今天", Some("CmdOrCtrl+2")))
                    .item(&menu_item(app.handle(), "view-upcoming", "计划", Some("CmdOrCtrl+3")))
                    .item(&menu_item(app.handle(), "view-anytime", "随时", Some("CmdOrCtrl+4")))
                    .item(&menu_item(app.handle(), "view-someday", "某天", Some("CmdOrCtrl+5")))
                    .item(&menu_item(app.handle(), "view-logbook", "日志簿", Some("CmdOrCtrl+6")))
                    .separator()
                    .item(&menu_item(app.handle(), "menu-search", "搜索", Some("CmdOrCtrl+F")))
                    .separator()
                    .item(&menu_item(app.handle(), "menu-settings", "设置", Some("CmdOrCtrl+,")))
                    .build()?;

                let window_menu = SubmenuBuilder::new(app, "窗口")
                    .minimize()
                    .separator()
                    .close_window()
                    .build()?;

                let help = SubmenuBuilder::new(app, "帮助")
                    .item(&menu_item(app.handle(), "menu-quick-entry-help", "快速入口说明", None))
                    .item(&menu_item(app.handle(), "menu-url-help", "URL scheme 说明", None))
                    .separator()
                    .about(None::<tauri::menu::AboutMetadata>)
                    .build()?;

                let menu = MenuBuilder::new(app)
                    .item(&file)
                    .item(&edit)
                    .item(&display)
                    .item(&window_menu)
                    .item(&help)
                    .build()?;
                app.set_menu(menu)?;
            }

            // Opt out of App Nap: the webview timers (reminder catch-up, command and
            // exit polls) must keep running while the window is occluded or the screen
            // is locked, or reminders would never fire for real users either.
            #[cfg(target_os = "macos")]
            {
                use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};
                let activity = NSProcessInfo::processInfo().beginActivityWithOptions_reason(
                    NSActivityOptions::UserInitiated | NSActivityOptions::IdleSystemSleepDisabled,
                    &NSString::from_str("todo-things timers (reminders, quick entry, exit drain)"),
                );
                std::mem::forget(activity);
            }

            let config_dir: PathBuf = app
                .path()
                .app_config_dir()
                .expect("No App config path was found!");
            std::fs::create_dir_all(&config_dir).expect("Couldn't create app config dir");
            let connection = rusqlite::Connection::open(config_dir.join("todo-things.sqlite"))
                .expect("Couldn't open app database");
            connection
                .pragma_update(None, "journal_mode", "WAL")
                .expect("Couldn't enable WAL mode");
            connection
                .pragma_update(None, "busy_timeout", 5000)
                .expect("Couldn't set busy timeout");
            app.manage(Db(Arc::new(Mutex::new(connection))));

            // Global Quick Entry shortcut: the persisted binding, else the default.
            // The user can change or disable it from the settings panel at runtime.
            {
                use tauri_plugin_global_shortcut::GlobalShortcutExt;
                let shortcut = load_quick_entry_shortcut(app.handle()).unwrap_or_else(|| DEFAULT_QUICK_ENTRY_SHORTCUT.to_string());
                if !shortcut.is_empty() {
                    let registered = app.global_shortcut().on_shortcut(shortcut.as_str(), |app, _shortcut, event| {
                        if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                            toggle_quick_entry(app.clone());
                        }
                    });
                    if let Err(error) = registered {
                        eprintln!("[quick-entry] shortcut {shortcut} unavailable: {error}");
                        let _ = app.global_shortcut().on_shortcut(DEFAULT_QUICK_ENTRY_SHORTCUT, |app, _s, event| {
                            if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                                toggle_quick_entry(app.clone());
                            }
                        });
                    }
                }
            }

            // Deep links: cold-start URL and runtime open-url events both queue the raw
            // string; the frontend parses/validates it with the shared pure parser.
            use tauri_plugin_deep_link::DeepLinkExt;
            app.deep_link().on_open_url(|event| {
                eprintln!("[deep-link] on_open_url fired");
                for url in event.urls() {
                    eprintln!("[deep-link] queueing {url}");
                    queue_command("deep-link", JsonValue::String(url.to_string()));
                }
            });
            if let Ok(Some(current)) = app.deep_link().get_current() {
                for url in current.iter() {
                    queue_command("deep-link", JsonValue::String(url.to_string()));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sqlite_execute,
            sqlite_select,
            poll_exit_request,
            poll_app_commands,
            debug_log,
            toggle_quick_entry,
            hide_quick_entry,
            quick_entry_saved,
            set_global_shortcut,
            get_quick_entry_shortcut,
            save_text_file_dialog,
            pick_text_file_dialog,
            request_exit
        ])
        .on_menu_event(|_app, event| {
            let id = event.id().as_ref();
            eprintln!("[menu] {id}");
            match id {
                "quit-app" => EXIT_REQUESTED.store(true, Ordering::SeqCst),
                "menu-quick-entry" | "menu-quick-entry-help" => queue_command("quick-entry", JsonValue::Null),
                "menu-url-help" => queue_command("show-url-help", JsonValue::Null),
                "menu-new-task" => queue_command("new-task", JsonValue::Null),
                "menu-new-project" => queue_command("new-project", JsonValue::Null),
                "menu-new-area" => queue_command("new-area", JsonValue::Null),
                "menu-import-backup" => queue_command("import-backup", JsonValue::Null),
                "menu-export-backup" => queue_command("export-backup", JsonValue::Null),
                "menu-search" => queue_command("search", JsonValue::Null),
                "menu-settings" => queue_command("settings", JsonValue::Null),
                "view-inbox" => queue_command("navigate", JsonValue::String("inbox".into())),
                "view-today" => queue_command("navigate", JsonValue::String("today".into())),
                "view-upcoming" => queue_command("navigate", JsonValue::String("upcoming".into())),
                "view-anytime" => queue_command("navigate", JsonValue::String("anytime".into())),
                "view-someday" => queue_command("navigate", JsonValue::String("someday".into())),
                "view-logbook" => queue_command("navigate", JsonValue::String("logbook".into())),
                _ => {}
            }
        })
        .on_window_event(|window, event| {
            match event {
                // Hold every MAIN window close: the frontend polls the flag, drains the
                // pending writes, and exits through request_exit. Rust→JS event delivery
                // is not relied on here.
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    if window.label() == "main" {
                        eprintln!("[exit-drain] window close requested");
                        api.prevent_close();
                        EXIT_REQUESTED.store(true, Ordering::SeqCst);
                    } else {
                        // Quick Entry and any future helper windows only hide.
                        let _ = window.hide();
                        api.prevent_close();
                    }
                }
                // Quick Entry hides when it loses focus (Things 3 behaviour).
                tauri::WindowEvent::Focused(false) => {
                    if window.label() == "quick-entry" {
                        let _ = window.hide();
                    }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app, event| {
            // Belt-and-braces: even if a quit gesture bypasses the flag (app.exit from
            // elsewhere), hold the exit unless the drain called request_exit.
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                eprintln!(
                    "[exit-drain] ExitRequested allowed={}",
                    EXIT_ALLOWED.load(Ordering::SeqCst)
                );
                if !EXIT_ALLOWED.load(Ordering::SeqCst) {
                    api.prevent_exit();
                }
            }
        });
}
