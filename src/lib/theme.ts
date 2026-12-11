export const THEME_KEY = "theme";

/**
 * Runs before the page paints (inlined in <head>) so the right theme shows
 * immediately, with no flash of the light one. It sets data-theme rather than a
 * class: React resets the <html> class when the page starts.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;

