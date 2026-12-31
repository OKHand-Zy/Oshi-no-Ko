# Oshi-no-Ko

這個 Chrome 擴充功能會擷取目前分頁的聲音，直接送到 Gemini Live Translate，再把原文和譯文顯示在網頁上。採用 BYOK (自備金鑰)。使用時只需 Chrome 和網路連線，無須安裝 Node.js、設定環境變數或啟動本機伺服器。

![Oshi-no-Ko 字幕浮窗與彈出視窗，使用日文和繁體中文範例字幕](docs/preview.png)

在[設定頁](docs/settings.png)的 **Overlay (字幕浮窗)** 區塊調整位置、透明度、字級或原文顯示，即可預覽樣式。預覽使用固定的日文和繁體中文範例，無須金鑰，也不會擷取音訊。

## 安裝與第一次使用

1. 在 [Google AI Studio](https://aistudio.google.com/apikey) 建立自己的 Gemini API Key (介面金鑰)。請確認專案可使用下方選擇的即時翻譯模型。
2. 用 Chrome 116 以上版本開啟 `chrome://extensions`，啟用 Developer mode (開發人員模式)。
3. 選取 Load unpacked (載入未封裝項目)，指定本專案的 `extension/` 目錄。如果已載入舊版，請按「重新載入」，再重新整理影片分頁。舊版設定不會自動匯入金鑰。
4. 按擴充功能圖示，選取 **Set up key (設定金鑰)**。貼上金鑰後，擴充功能會自動向 Google 查詢模型。從下方的 **Model (模型)** 選單選取即時翻譯模型，再選擇 **Target language (目標語言)**，按 **Test connection (測試連線)**。
5. 測試成功後，按 **Save key (儲存金鑰)**。回到播放影片或直播的分頁，按擴充功能圖示，再按 **Start (開始)**。預設譯為繁體中文。

## 自動取得即時翻譯模型

停止輸入金鑰約半秒後，擴充功能會呼叫 Gemini 的 `models.list`，讀取所有分頁。它會依模型識別碼篩選 Live Translate (即時翻譯) 系列。若回應列出支援的方法，模型必須支援 `bidiGenerateContent`。一般即時對話模型不會出現在選單。[Google 模型清單規格](https://aistudio.google.com/api-reference/models/list-models) · [即時翻譯規格](https://aistudio.google.com/docs/live-api/live-translate)

- **尚未儲存的金鑰**　可先選模型和測試連線。按 **Save key (儲存金鑰)** 或 **Replace key (更換金鑰)** 後，選擇才會套用到翻譯。清空輸入欄會回到原本金鑰的清單。
- **已儲存的金鑰**　開啟設定頁時會重新查詢。可按 **Refresh models (重新整理模型)** 手動更新。彈出視窗會沿用最近一分鐘的查詢結果。
- **清單為空或查詢失敗**　請依提示檢查金鑰、專案權限或網路，再重新整理。查詢模型不會啟動音訊擷取。若要確認所選模型接受這把金鑰，請按 **Test connection (測試連線)**。

擴充功能只向 `https://generativelanguage.googleapis.com` 請求模型清單。金鑰放在 `x-goog-api-key` 請求標頭。更新擴充功能時，Chrome 可能要求授予該網域的存取權。

## 測試連線

在設定頁的 **Translation (翻譯)** 區塊按 **Test connection (測試連線)**。欄位有新金鑰時，測試會使用新金鑰。留空時會使用已儲存的金鑰。測試不會儲存或取代金鑰，也不會擷取或傳送音訊。

擴充功能會向 Gemini 送出與正式翻譯相同的模型和語言設定。收到 `setupComplete` 後，頁面會顯示已通過測試的模型，並立即關閉測試連線。這能確認 Gemini 接受該金鑰和設定。若要驗證字幕輸出，請在播放人聲的分頁啟動翻譯。[Gemini Live 連線流程](https://aistudio.google.com/docs/live-api/get-started-websocket)

若連線失敗，請依提示檢查金鑰、模型權限、配額或網路。測試只嘗試一次。修改金鑰、模型或目標語言後，請重新測試。

## 切換模型

使用已儲存的金鑰時，在彈出視窗或設定頁選擇模型，擴充功能會自動儲存選擇，並透過 Chrome 同步偏好設定。若先前的模型不在新清單中，會選取清單中的第一個模型。下表列出兩個範例，實際選項以查詢結果為準。

| 模型與計費說明 | Model ID (模型識別碼) |
| --- | --- |
| [Gemini 3.5 Live Translate Preview](https://aistudio.google.com/docs/models/gemini-3.5-live-translate-preview#pricing)（預設） | `gemini-3.5-live-translate-preview` |
| [Gemini 4 Live Translate](https://aistudio.google.com/docs/models/gemini-4-live-translate#pricing) | `gemini-4-live-translate` |

翻譯中切換模型會重新連線。原音和已有字幕會保留，重連期間的語音可能缺少字幕。暫停時切換模型，擴充功能會等到你按 **Resume (繼續)** 才連線。**Reset defaults (重設預設值)** 會優先選用 3.5。若清單沒有 3.5，則選用第一個模型。

## 目標語言

設定頁和彈出視窗共用 **Target language (目標語言)** 選單。每個選項都顯示英文名稱和語言代碼，例如 `English(en)`。**Common languages (常用語言)** 列在前面，**More languages (其他語言)** 依英文名稱排序。

中文選項只保留 [Gemini 即時翻譯支援的語言](https://aistudio.google.com/docs/live-api/live-translate#supported-languages) 中的 `Traditional Chinese(zh-Hant)`（預設）和 `Simplified Chinese(zh-Hans)`。舊版的 `zh-TW` 設定會自動改為 `zh-Hant`。變更後，測試連線會使用新語言。正在進行的翻譯需停止再開始，才會套用新語言。

## 操作

- 一次翻譯一個分頁。按 **Switch tab (切換分頁)** 會先停止舊分頁的翻譯。
- 按 **Pause (暫停)** 會中斷 Gemini 連線，分頁仍可播放原音。按 **Resume (繼續)** 會建立新連線。
- 按 **Stop (停止)** 或字幕視窗的 × 可結束擷取。重新整理或離開該網頁時也會停止。快捷鍵為 `Ctrl+Shift+Y`，macOS 使用 `Command+Shift+Y`。
- 字幕的字級、位置、透明度、歷史筆數、保留時間、原文顯示和鎖定狀態可在翻譯中調整。
- 字幕從建立時開始計算保留時間。靜音或暫停期間也會清除過期字幕。調整瀏覽器視窗大小會暫時調整字幕位置，保留原本儲存的大小與位置。
- 在 **Settings (設定)** 中可更換或移除金鑰。這兩種操作會停止翻譯。重設字幕偏好不會清除金鑰。

## 金鑰、音訊與費用

| 儲存方式 | 行為 |
| --- | --- |
| 預設 | 使用 `chrome.storage.session`。完全結束 Chrome、重新載入、停用或更新擴充功能後，請重新輸入。 |
| Remember on this device (記在這台裝置) | 使用 `chrome.storage.local`。擴充功能限制只有受信任的擴充功能環境可以讀取。金鑰未另行加密，請只在私人裝置使用。 |

金鑰不會寫入 `chrome.storage.sync`，也不會傳到網頁字幕程式。切換儲存方式時，請重新貼上金鑰並按 **Replace key (更換金鑰)**。移除金鑰只會清除這個擴充功能的副本。如有外洩，請到 Google AI Studio 撤銷舊金鑰。[Chrome 儲存說明](https://developer.chrome.com/docs/extensions/reference/api/storage) · [Google 金鑰管理說明](https://aistudio.google.com/docs/api-key)

擴充功能透過 WebSocket (雙向通訊協定) 直接連線到 Google。連線網址包含金鑰。分享開發人員工具畫面或網路紀錄前，請遮蔽完整網址。[Gemini Live 連線規格](https://aistudio.google.com/docs/live-api/get-started-websocket)

啟動後，Google 會收到該分頁的音訊。擴充功能只播放原音，並顯示 Gemini 回傳的字幕。用量計入你的 Google 專案，可能產生費用。請先確認音訊適合傳送，並查看所選模型的計費說明。

## 疑難排解

- **Start 無法使用**　先設定金鑰。Chrome 內建頁面無法注入字幕，請在一般影片網頁操作。
- **Gemini 拒絕連線**　檢查金鑰、專案權限和模型存取資格。若已達配額，請先查看專案用量。
- **沒有字幕**　確認分頁正在播放人聲。網路暫時中斷時會自動重試，連續失敗最多重試四次。停止後可從擴充功能圖示查看錯誤。

## 開發與測試

- `extension/api-key.js` 檢查金鑰格式。`credentials.js` 管理金鑰的讀取、儲存和移除。
- `extension/settings.js` 定義偏好設定的預設值與有效範圍。設定頁和彈出視窗共用 `settings-form.js` 和 `controls.css`。
- `extension/models.js` 查詢和篩選模型。`model-picker.js` 管理選單、取消舊查詢和保留選擇。
- `extension/service-worker.js` 控制分頁和擷取流程。只有擴充功能的 Offscreen Document (離屏文件) 能透過訊息取得金鑰。
- `extension/offscreen.js` 管理音訊。`audio-worklet.js` 產生 16 kHz、單聲道、16 位元的 PCM (脈衝編碼調變) 音訊，每段 100 毫秒。
- `extension/gemini-live.js` 負責連線、傳送音訊、接收字幕及重試。
- `extension/captions.js` 合併原文與譯文、更新字幕並清除過期紀錄。`content-script.js` 管理字幕視窗。兩者依此順序載入。

開發者可用 Node.js 22.7 以上版本執行下列測試。測試使用模擬資料，不需要真實金鑰或額外套件。

```sh
node --test tests/*.test.mjs
```
