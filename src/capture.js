import { discoverAgreement } from "./discovery.js";

function suggest(event) {
  if (!event.isTrusted) return;
  const button =
    event.type === "click"
      ? event.target.closest?.("button,input[type=submit],[role=button]")
      : event.submitter;
  const form = event.target.closest?.("form") || button?.form;
  if (event.type === "click" && !button) return;
  const signup =
    /sign\s?up|register|creat(?:e|ing) (?:an? |your )?account|join now/i;
  const buttonText =
    button?.textContent?.trim() ||
    button?.getAttribute("aria-label") ||
    (button?.matches("input[type=submit]") ? button.getAttribute("value") : "");
  if (
    !signup.test(buttonText || "") &&
    !(
      form &&
      (form.querySelector('input[autocomplete="new-password"]') ||
        signup.test(location.pathname)) &&
      (event.type === "submit" || button?.type === "submit")
    )
  )
    return;
  const found = discoverAgreement(form);
  if (found.url)
    chrome.runtime.sendMessage({ type: "signup", ...found }).catch(() => {});
}
document.addEventListener("submit", suggest, true);
document.addEventListener("click", suggest, true);
