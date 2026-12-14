import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // A screen opened in the last 3 minutes comes back at once from the
    // browser instead of being asked for again (Extra Works Hub DECISIONS
    // 0072: every request saved leaves room on the free hosting plan). Every
    // save clears it with revalidatePath, so one's own change always shows.
    staleTimes: { dynamic: 180 },
    // The import sends the quarter's units (read from the Excel in the
    // browser) to the server in one go: ~600 units with all their columns.
    serverActions: { bodySizeLimit: "5mb" },
  },
};

export default nextConfig;
