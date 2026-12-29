// Tiny front for the static site.
// html_handling "none" keeps /getting-started.html at 200 (links and the Drop mirror use the .html name),
// but then "/" is not mapped to index.html, so do that mapping here. Everything else is served as-is.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      url.pathname = "/index.html";
      const res = await env.ASSETS.fetch(new Request(url, request));
      return new Response(res.body, res);
    }
    return env.ASSETS.fetch(request);
  },
};
