/** @type {import('next').NextConfig} */
export default {
  devIndicators: false,
  reactStrictMode: true,
  distDir: process.env.QRNM_BUILD_DIR || ".next",
};
