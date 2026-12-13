// The commit this build was made from. Set at deploy time:
//   npx vercel deploy --prod --build-env NEXT_PUBLIC_APP_VERSION=$(git rev-parse --short HEAD)
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";
