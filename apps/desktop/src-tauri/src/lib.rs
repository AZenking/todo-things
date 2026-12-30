use serde_json::{Map, Value as JsonValue};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::menu::{MenuBuilder, SubmenuBuilder};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

/// Set once the frontend finished its exit drain and asks for the real quit.
static EXIT_ALLOWED: AtomicBool = AtomicBool::new(false);

/// Set when a close/quit gesture asks the app to exit; the frontend polls this so the
/// exit drain (ARCHITECTURE §4.3) runs before anything is torn down.
static EXIT_REQUESTED: AtomicBool = AtomicBool::new(false);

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // Standard macOS menu bar: Cmd+W closes the window through tauri's
            // close-requested hook, and the custom quit item routes Cmd+Q through the
            // exit drain (ARCHITECTURE §4.3). The PREDEFINED quit item cannot be used:
            // on macOS it calls NSApp terminate: directly and never fires
            // RunEvent::ExitRequested, which would drop unsaved writes.
            #[cfg(target_os = "macos")]
            {
                let quit = tauri::menu::MenuItem::with_id(app, "quit-app", "退出 Todo Things", true, Some("CmdOrCtrl+Q"))?;
                let file = SubmenuBuilder::new(app, "文件")
                    .close_window()
                    .separator()
                    .item(&quit)
                    .build()?;
                let menu = MenuBuilder::new(app).item(&file).build()?;
                app.set_menu(menu)?;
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
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sqlite_execute,
            sqlite_select,
            poll_exit_request,
            save_text_file_dialog,
            pick_text_file_dialog,
            request_exit
        ])
        .on_menu_event(|_app, event| {
            if event.id() == "quit-app" {
                eprintln!("[exit-drain] menu quit-app fired");
                EXIT_REQUESTED.store(true, Ordering::SeqCst);
            }
        })
        .on_window_event(|_window, event| {
            // Hold every window close: the frontend polls the flag, drains the pending
            // writes, and exits through request_exit. Rust→JS event delivery is not
            // relied on here.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                eprintln!("[exit-drain] window close requested");
                api.prevent_close();
                EXIT_REQUESTED.store(true, Ordering::SeqCst);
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
