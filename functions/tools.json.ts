// GET /tools.json
// The old library data file was removed from the build (it held the pre-launch Arabic data and
// the site never read it). Its edge cache entry can outlive the deploy for up to a week, so this
// function answers the path directly and makes the removal visible now: a plain 404, no body.
export const onRequest: PagesFunction = async () => new Response('Not found', {
  status: 404,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
});
