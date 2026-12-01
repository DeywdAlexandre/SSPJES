/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                background: '#1e1e1e', // Editor background
                sidebar: '#252526',    // Sidebar background
                activityBar: '#333333', // Activity bar background
                border: '#3c3c3c',      // Border color
                primary: '#007acc',     // VS Code Blue
                secondary: '#858585',   // Subtle text
                surface: '#2d2d2d',     // Hover/Active items
                text: '#cccccc',        // Default text
            },
            backgroundImage: {
                'glass-gradient': 'linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0) 100%)',
            }
        },
    },
    plugins: [],
}
