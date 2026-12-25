/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
    '@almash/kit/css/old-browsers': {},   // phones that know no CSS layers get the styles too
  },
}

export default config
