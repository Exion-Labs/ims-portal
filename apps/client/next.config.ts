import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@ims/ui", "@ims/api-client"],
  async headers() {
    // These pages are opened from emailed links that carry a single-use token.
    return ["/accept-invite", "/reset-password"].map((source) => ({
      source,
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }));
  },
};

export default nextConfig;
