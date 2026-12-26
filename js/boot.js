// Made by tools/boot_text.mjs from js/lang: do not change it by hand. Plain old JavaScript: it must run where the game cannot.
(function () {
  var all = {
 "en": [ "Browser not supported. Update iOS or use a recent browser.", "Loading error. Reload the page.", "Slow loading… check your connection and reload.", "Something is wrong: close the app and open it again."],
 "it": [ "Browser non supportato. Aggiorna iOS o usa un browser recente.", "Errore di caricamento. Ricarica la pagina.", "Caricamento lento… controlla la connessione e ricarica.", "Qualcosa non va: chiudi l’app e riaprila."],
 "es": [ "Navegador no compatible. Actualiza iOS o usa un navegador reciente.", "Error de carga. Recarga la página.", "Carga lenta… revisa tu conexión y recarga.", "Algo no funciona: cierra la app y vuelve a abrirla."],
 "fr": [ "Navigateur non pris en charge. Mets iOS à jour ou utilise un navigateur récent.", "Erreur de chargement. Recharge la page.", "Chargement lent… vérifie ta connexion et recharge.", "Un problème est survenu : ferme l’app et rouvre-la."],
 "de": [ "Browser nicht unterstützt. Aktualisiere iOS oder nutze einen neueren Browser.", "Ladefehler. Lade die Seite neu.", "Lädt langsam … prüf deine Verbindung und lade neu.", "Etwas stimmt nicht: Schließ die App und öffne sie erneut."],
 "pt-BR": [ "Navegador não compatível. Atualize o iOS ou use um navegador recente.", "Erro ao carregar. Recarregue a página.", "Carregamento lento… verifique sua conexão e recarregue.", "Algo deu errado: feche o app e abra de novo."],
 "nl": [ "Browser niet ondersteund. Update iOS of gebruik een recente browser.", "Laden mislukt. Laad de pagina opnieuw.", "Het laden duurt lang… controleer je verbinding en laad opnieuw.", "Er ging iets mis: sluit de app en open hem opnieuw."],
 "pl": [ "Przeglądarka nieobsługiwana. Zaktualizuj iOS lub użyj nowszej.", "Błąd ładowania. Odśwież stronę.", "Wolne ładowanie… sprawdź połączenie i odśwież stronę.", "Coś poszło nie tak: zamknij aplikację i otwórz ją ponownie."],
 "tr": [ "Tarayıcı desteklenmiyor. iOS’i güncelle veya yeni bir tarayıcı kullan.", "Yükleme hatası. Sayfayı yenile.", "Yükleme yavaş… bağlantını kontrol edip sayfayı yenile.", "Bir sorun oluştu: uygulamayı kapatıp yeniden aç."],
 "ru": [ "Браузер не поддерживается. Обнови iOS или используй современный браузер.", "Ошибка загрузки. Обнови страницу.", "Медленная загрузка… проверь подключение и обнови страницу.", "Что-то пошло не так: закрой приложение и открой его снова."],
 "ja": [ "非対応のブラウザです。iOSを更新するか、最新のブラウザをお使いください。", "読み込みエラーです。ページを再読み込みしてください。", "読み込みに時間がかかっています。通信環境を確認して、再読み込みしてください。", "問題が発生しました。アプリを終了して、開き直してください。"],
 "ko": [ "지원하지 않는 브라우저예요. iOS를 업데이트하거나 최신 브라우저를 사용해 주세요.", "로딩 오류가 발생했어요. 페이지를 새로고침해 주세요.", "로딩이 느려요. 네트워크 연결을 확인하고 새로고침해 주세요.", "문제가 발생했어요. 앱을 종료한 후 다시 열어 주세요."],
 "zh-Hans": [ "不支持此浏览器。请更新 iOS 或使用新版浏览器。", "加载出错。请刷新页面。", "加载较慢，请检查网络连接并刷新页面。", "出了点问题，请关闭 App 后重新打开。"],
 "zh-Hant": [ "不支援此瀏覽器。請更新 iOS 或使用較新的瀏覽器。", "載入失敗。請重新載入頁面。", "載入較慢，請檢查網路連線並重新載入頁面。", "發生問題，請關閉 App 後重新開啟。"]
};
  var list = (window.PT_NATIVE && window.PT_NATIVE.langs) || navigator.languages || [navigator.language || 'en'], now = null;
  try { list = [JSON.parse(window.localStorage.getItem('partytunnel.v1')).settings.lang].concat(list); } catch (e) { /* nothing chosen yet */ }
  for (var i = 0; i < list.length && !now; i++) {
    var s = String(list[i] || '').toLowerCase(), base = s.split('-')[0];
    var code = base === 'zh' ? (/hant|-tw|-hk|-mo/.test(s) ? 'zh-Hant' : 'zh-Hans') : base === 'pt' ? 'pt-BR' : base;
    now = all[code];
  }
  window.PT_BOOT = { all: all, now: now || all.en };
})();
