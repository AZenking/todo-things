use serde_json::{Map, Value as JsonValue};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};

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

#[tauri::command]
fn read_backup_file(path: String) -> Result<String, String> {
    let metadata = std::fs::metadata(&path).map_err(|e| format!("无法读取备份文件：{e}"))?;
    if metadata.len() > 64 * 1024 * 1024 {
        return Err("备份文件超过大小限制（64 MiB）".into());
    }
    std::fs::read_to_string(&path).map_err(|e| format!("无法读取备份文件：{e}"))
}

#[tauri::command]
fn write_backup_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("无法写入备份文件：{e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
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
            read_backup_file,
            write_backup_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
