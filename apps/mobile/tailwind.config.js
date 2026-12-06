import nativewind from 'nativewind/preset';

export default {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [nativewind],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: '#E7EFE4',
        surface: '#DCE7D9',
        ink: '#13282D',
        teal: '#0B5563',
        coral: '#F06449',
        sage: '#C9D8C5',
      },
      fontFamily: {
        sans: ['Manrope_400Regular'],
        semibold: ['Manrope_600SemiBold'],
        display: ['Manrope_700Bold'],
        arabic: ['IBMPlexSansArabic_400Regular'],
      },
      borderRadius: {
        card: '24px',
        hero: '30px',
      },
    },
  },
  plugins: [],
};
