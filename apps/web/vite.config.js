import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
    plugins: [react()],

    server: {
        allowedHosts: ["herself-overnight-halves.ngrok-free.dev"],
        port: 5173,
        headers: {
            "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
        },
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes("node_modules")) return undefined;
                    if (id.includes("react") || id.includes("react-router-dom")) return "react";
                    if (id.includes("framer-motion")) return "motion";
                    if (id.includes("firebase")) return "firebase";
                    if (id.includes("socket.io-client") || id.includes("engine.io-client")) return "socket";
                    if (id.includes("gsap")) return "gsap";
                    if (id.includes("lenis")) return "scroll";
                    return "vendor";
                },
            },
        },
    },
});
