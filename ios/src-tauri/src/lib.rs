// ABOUTME: Tauri shell for the Oh My Beliefs frontend — a thin WKWebView
// ABOUTME: around the same Vite bundle the website serves, talking to the live Worker API.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
