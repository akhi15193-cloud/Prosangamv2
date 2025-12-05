export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { display: ['ui-sans-serif','system-ui','Inter','sans-serif'] },
      boxShadow: { soft: '0 10px 25px rgba(0,0,0,0.08)' },

      // Custom colours and animations for a richer visual experience.
      colors: {
        brand: 'var(--brand)'
      },

      keyframes: {
        // Simple fade in animation used on page containers and cards
        fade: {
          from: { opacity: '0' },
          to: { opacity: '1' }
        },
        // Slide up animation for subtle vertical motion
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        // Shimmer effect for skeleton loaders
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' }
        }
      },

      animation: {
        fade: 'fade 0.4s ease-out forwards',
        slideUp: 'slideUp 0.5s ease-out forwards',
        shimmer: 'shimmer 1.5s linear infinite'
      }
    }
  },
  plugins: []
};
