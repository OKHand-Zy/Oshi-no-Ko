# ![Oshi-no-Ko](docs/banner.svg)

<p align="center">
  <strong>為影片和直播加上即時雙語字幕</strong><br>
  Chrome 116+ · Gemini Live Translate
</p>

<p align="center">
  <a href="#快速開始">安裝</a> ✦
  <a href="#字幕操作">字幕</a> ✦
  <a href="#模型與語言">翻譯</a> ✦
  <a href="#金鑰與費用">金鑰</a> ✦
  <a href="#疑難排解">疑難排解</a>
</p>

![Oshi-no-Ko 在影片上顯示日文原文「今夜は星がきれいだね。」和繁中譯文「今晚的星星真美。」右側是翻譯與字幕控制面板。](docs/preview.png)

## 快速開始

Oshi-no-Ko 會保留分頁原音，並在影片上顯示原文和譯文。預設譯為**繁體中文**。這款 Chrome Extension (擴充功能) 採用 BYOK (自備金鑰)，需要網路連線，無須安裝 Node.js 或啟動本機伺服器。

1. **載入擴充功能**　[下載專案](https://github.com/OKHand-Zy/Oshi-no-Ko/archive/refs/heads/main.zip)並解壓縮。在 `chrome://extensions` 啟用 Developer mode (開發人員模式)。按 **Load unpacked (載入未封裝項目)**，選取內含 `manifest.json` 的 [`extension/`](extension/) 資料夾。
2. **設定金鑰**　在 [Google AI Studio](https://aistudio.google.com/apikey) 建立 Gemini API Key (介面金鑰)。按 Oshi-no-Ko 圖示，選擇 **Set up key (設定金鑰)**。貼上金鑰後，擴充功能會自動向 Google 查詢模型。
3. **測試並儲存**　選擇 Model (模型) 和 Target language (目標語言)。按 **Test connection (測試連線)**。成功後，按 **Save key (儲存金鑰)**。
4. **開始翻譯**　回到播放人聲的分頁，按 Oshi-no-Ko 圖示，再按 **Start (開始)**。最新一筆字幕左側會出現淡金色星芒和冰藍色光條。

> **翻譯時，Oshi-no-Ko 會把分頁音訊直接傳給 Google 的 Gemini 服務。** 請先確認音訊適合分享。用量計入你的 Google 專案，[可能產生費用](#金鑰與費用)。預覽字幕、查詢模型及測試連線都不會擷取音訊。

<details>
<summary><strong>預覽字幕樣式，無須金鑰</strong></summary>

開啟 **Oshi-no-Ko Settings (設定頁)**，在 **Overlay (字幕浮窗)** 調整位置、不透明度、字級或原文顯示。預覽會立即更新。範例固定使用日文和繁體中文。

![Oshi-no-Ko 設定頁。左側管理金鑰、模型和語言，右側預覽字幕並設定保留時間。](docs/settings.png)

</details>

<details>
<summary><strong>更新已安裝的版本</strong></summary>

將新版 `extension/` 的內容放入原資料夾。在 `chrome://extensions` 按「重新載入」，再重新整理影片分頁。舊版設定不會自動匯入金鑰。

</details>

## 字幕操作

按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Y</kbd> 開始或停止翻譯。macOS 請用 <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>Y</kbd>。

| 按鈕 | 操作效果 |
| --- | --- |
| **Pause (暫停)** | 中斷 Gemini 連線，繼續播放原音。 |
| **Resume (繼續)** | 重新連線，從當下的語音繼續翻譯。 |
| **Clear (清除)** | 清空目前的字幕，繼續翻譯。 |
| **Switch tab (切換分頁)** | 先停止舊分頁，再翻譯目前分頁。一次只能翻譯一個分頁。 |
| **Stop (停止)** 或 **×** | 結束音訊擷取。重新整理或離開網頁也會停止。 |

### 調整浮窗

拖曳標題列移動浮窗，拖曳右下角調整大小。開啟 **Lock window (鎖定視窗)** 可固定位置和大小。按 **Reset window (重設視窗)** 可回到所選位置與預設大小。

在彈出視窗或設定頁修改下列選項，翻譯中的字幕會立即更新。

| 選項 | 預設值 | 可調範圍 |
| --- | --- | --- |
| Position (位置) | 頂端 | 頂端、中央、底部 |
| Opacity (不透明度) | 82% | 35% 至 95% |
| Font size (字級) | 100% | 75% 至 150%，每次調整 5% |
| Show original text (顯示原文) | 開啟 | 關閉後只顯示譯文 |
| History blocks (字幕筆數) | 40 筆 | 8 至 80 筆 |
| Retention minutes (保留時間) | 30 分鐘 | 1 至 240 分鐘 |

每筆字幕從建立時開始計時。即使靜音或暫停，過期字幕仍會清除。縮放瀏覽器視窗時，浮窗會暫時調整位置與大小，保留原本儲存的設定。

## 模型與語言

彈出視窗和設定頁共用同一組選項。兩種變更的生效時間不同。

- **切換模型會自動重連。** 使用已儲存的金鑰時，擴充功能會記住所選模型。重連時會保留原音和既有字幕，期間的語音可能缺少字幕。暫停時切換模型，按 **Resume (繼續)** 才會連線。
- **變更目標語言後，請停止再開始翻譯。** 測試連線會立即使用新語言。[78 種語言選項](extension/target-languages.js)包含繁體中文 `zh-Hant` 和簡體中文 `zh-Hans`。舊版的 `zh-TW` 會自動改為 `zh-Hant`。

<details>
<summary><strong>查詢模型與選擇語言</strong></summary>

- **預設模型**　原模型不在清單時，擴充功能會選取第一個模型。按 **Reset defaults (恢復預設值)** 會優先選用 Gemini 3.5，並保留金鑰。若清單沒有 3.5，則選用第一個模型。
- **輸入新金鑰**　停止輸入約半秒後，擴充功能會查詢模型。按 **Save key (儲存金鑰)** 或 **Replace key (更換金鑰)** 才會套用所選模型。清空欄位可回到原本金鑰的清單。
- **更新清單**　開啟設定頁時會重新查詢。彈出視窗會沿用最近一分鐘的結果。按 **Refresh models (重新整理模型)** 可手動更新。
- **尋找語言**　選單先列出 **Common languages (常用語言)**，再依英文名稱排列 **More languages (其他語言)**。每個選項都附上[語言代碼](https://aistudio.google.com/docs/live-api/live-translate#supported-languages)。

</details>

<details>
<summary><strong>模型篩選與連線測試如何運作？</strong></summary>

擴充功能呼叫 [`models.list`](https://aistudio.google.com/api-reference/models/list-models) 讀取所有分頁，只列出 [Live Translate (即時翻譯)](https://aistudio.google.com/docs/live-api/live-translate) 系列。若回應列出支援的方法，模型必須支援 `bidiGenerateContent`。

**Test connection (測試連線)** 優先使用輸入欄中的新金鑰。欄位留空時，使用已儲存的金鑰。測試只連線一次，送出所選模型和語言。收到 [`setupComplete`](https://aistudio.google.com/docs/live-api/get-started-websocket) 後就關閉連線，不會儲存或取代金鑰。若要驗證字幕輸出，請在播放人聲的分頁開始翻譯。

</details>

## 金鑰與費用

開始翻譯前，請點選模型名稱查看計費說明。下表列出兩個範例，可用模型以 Google 回傳的清單為準。

| 模型與計費說明 | Model ID (模型識別碼) |
| --- | --- |
| [Gemini 3.5 Live Translate Preview](https://aistudio.google.com/docs/models/gemini-3.5-live-translate-preview#pricing) | `gemini-3.5-live-translate-preview` |
| [Gemini 4 Live Translate](https://aistudio.google.com/docs/models/gemini-4-live-translate#pricing) | `gemini-4-live-translate` |

### 金鑰會存在哪裡？

Chrome 會同步偏好設定。**金鑰不會同步，也不會傳給網頁中的字幕程式。**

- **This session (本次工作階段)**　預設只保留到完全結束 Chrome。重新載入、停用或更新擴充功能後，也要重新輸入金鑰。
- **Remember on this device (記在這台裝置)**　關閉 Chrome 後仍會保留金鑰。金鑰未另行加密，請只在私人裝置使用。

更換或移除金鑰都會停止翻譯。切換儲存方式時，請重新貼上金鑰，再按 **Replace key (更換金鑰)**。**Remove key (移除金鑰)** 只會刪除擴充功能中的副本。若金鑰外洩，請到 [Google AI Studio](https://aistudio.google.com/apikey) 撤銷。

> **分享截圖或網路紀錄前，請遮蔽完整的 WebSocket (雙向通訊協定) 連線網址與 `x-goog-api-key` 請求標頭。** 兩者都含有金鑰。

<details>
<summary><strong>查看連線網域與儲存說明</strong></summary>

擴充功能只向 `https://generativelanguage.googleapis.com` 查詢模型清單，並用 `x-goog-api-key` 標頭傳送金鑰。更新時，Chrome 可能會要求你授予該網域的存取權。

預設用 `chrome.storage.session` 暫存金鑰。選擇記在裝置時，擴充功能改用 `chrome.storage.local`，只允許受信任的擴充功能環境讀取。金鑰不會寫入 `chrome.storage.sync`。

[Chrome 儲存說明](https://developer.chrome.com/docs/extensions/reference/api/storage) · [Google 金鑰管理說明](https://aistudio.google.com/docs/api-key) · [Gemini Live 連線規格](https://aistudio.google.com/docs/live-api/get-started-websocket)

</details>

## 疑難排解

| 遇到的情況 | 處理方式 |
| --- | --- |
| 無法開始翻譯 | 確認已儲存金鑰並選好模型。請在一般影片網頁操作，Chrome 內建頁面無法顯示字幕。 |
| 模型清單空白 | 檢查網路、金鑰與專案權限，再按 **Refresh models (重新整理模型)**。 |
| Gemini 拒絕連線 | 確認專案有權使用所選模型，並檢查配額。修改設定後，重新測試連線。 |
| 連線成功卻沒有字幕 | 確認分頁正在播放人聲。網路中斷時，翻譯最多會自動重試 4 次。若翻譯停止，按擴充功能圖示查看錯誤。 |

## 開發與測試

在專案根目錄使用 Node.js 22.7 以上版本執行[測試](tests/)。測試使用模擬資料，無須真實金鑰或額外套件。

```sh
node --test tests/*.test.mjs
```

<details>
<summary><strong>查看原始碼索引</strong></summary>

| 功能 | 主要檔案 |
| --- | --- |
| 金鑰 | [`api-key.js`](extension/api-key.js) 檢查格式。[`credentials.js`](extension/credentials.js) 讀取、儲存和移除金鑰。 |
| 偏好設定 | [`settings.js`](extension/settings.js) 定義預設值與範圍。設定頁和彈出視窗共用 [`settings-form.js`](extension/settings-form.js) 和 [`controls.css`](extension/controls.css)。 |
| 模型 | [`models.js`](extension/models.js) 查詢與篩選模型。[`model-picker.js`](extension/model-picker.js) 更新選單、取消舊查詢並保留選擇。 |
| 分頁 | [`service-worker.js`](extension/service-worker.js) 控制分頁與擷取流程。只有 Offscreen Document (離屏文件) 能透過訊息取得金鑰。 |
| 音訊 | [`offscreen.js`](extension/offscreen.js) 管理音訊。[`audio-worklet.js`](extension/audio-worklet.js) 每 100 毫秒產生一段 16 kHz、單聲道、16 位元的 PCM (脈衝編碼調變) 音訊。 |
| 翻譯 | [`gemini-live.js`](extension/gemini-live.js) 管理連線、傳送音訊、接收字幕及重試。 |
| 字幕 | 先載入 [`captions.js`](extension/captions.js) 合併原文與譯文並清除過期紀錄，再載入 [`content-script.js`](extension/content-script.js) 管理浮窗。 |

</details>

本專案採用 [Apache License 2.0](LICENSE) 授權。
