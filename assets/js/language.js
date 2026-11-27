"use strict";

(() => {
  const englishPage = "campervan-service-explorer.html";
  const portuguesePage = "campervan-service-explorer-pt.html";

  const button = document.querySelector("[data-language-switch]");
  if (!button) return;

  const isPortuguese = document.documentElement.lang.toLowerCase().startsWith("pt");
  const targetPage = isPortuguese ? englishPage : portuguesePage;

  try {
    const savedLanguage = localStorage.getItem("campervan-language");
    if (savedLanguage === "pt-PT" && !isPortuguese) {
      window.location.replace(portuguesePage);
      return;
    }
    if (savedLanguage === "en" && isPortuguese) {
      window.location.replace(englishPage);
      return;
    }
  } catch (_) {
    // Continue without persistence when storage is unavailable.
  }

  button.addEventListener("click", () => {
    const language = isPortuguese ? "en" : "pt-PT";
    try {
      localStorage.setItem("campervan-language", language);
    } catch (_) {
      // Navigation still works when storage is unavailable.
    }

    window.location.href = targetPage;
  });
})();
