"use client";

/** Lỗi ở khung ngoài cùng: lúc này chưa có CSS và bản dịch nên viết thẳng cả ba thứ tiếng. */
export default function GlobalError() {
  return (
    <html lang="vi">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#111110", color: "#f7f3ec", font: "16px/1.6 system-ui, sans-serif", textAlign: "center" }}>
        <main style={{ padding: 24 }}>
          <title>HUDE</title>
          <p>Trang chưa mở được.<br />This page didn’t load.<br />個頁面開唔到。</p>
          <button onClick={() => location.reload()} style={{ minHeight: 48, padding: "0 24px", border: 0, borderRadius: 12, background: "#fff1dc", color: "#1c1208", font: "inherit", fontWeight: 600, cursor: "pointer" }}>Tải lại / Reload / 再載入</button>
        </main>
      </body>
    </html>
  );
}
