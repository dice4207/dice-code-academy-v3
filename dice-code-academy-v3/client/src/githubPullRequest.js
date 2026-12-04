const pullRequestPath = /^\/([a-z\d-]{1,39})\/([a-z\d_.-]{1,100})\/pull\/([1-9]\d{0,9})\/?$/i;

export function githubPullRequest(url) {
  try {
    const project = new URL(url);
    return project.origin === 'https://github.com' && !project.username && !project.password
      ? project.pathname.match(pullRequestPath)
      : null;
  } catch {
    return null;
  }
}
