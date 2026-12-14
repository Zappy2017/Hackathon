if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
        try {
            const registration =
                await navigator.serviceWorker.register("./sw.js");

            console.log("PWA Service Worker registered!");
        } catch (error) {
            console.error("Service Worker registration failed:", error);
        }
    });
}
