// Reads your public GitHub numbers into profile/data/github.json.
// Runs in GitHub Actions with the built-in GITHUB_TOKEN. Without a token it skips quietly.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('profile/config.json', ROOT), 'utf8'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const login = process.env.GITHUB_USER || config.username;

if (!token) {
  console.log('Sem GITHUB_TOKEN: busca pulada. Os cards continuam com dados de exemplo até a Action rodar no GitHub.');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL respondeu ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GitHub GraphQL: ${JSON.stringify(json.errors)}`);
  return json.data;
}

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const { user } = await gql(
  `query($login: String!) {
    user(login: $login) {
      login
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }`,
  { login },
);
if (!user) throw new Error(`Usuário ${login} não encontrado no GitHub.`);

// All-time commits: one query per year you have contributions in.
let commits = 0;
for (const year of user.contributionsCollection.contributionYears) {
  const r = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) { totalCommitContributions } }
    }`,
    { login, from: `${year}-01-01T00:00:00Z`, to: new Date(Math.min(Date.parse(`${year}-12-31T23:59:59Z`), Date.now())).toISOString() },
  );
  commits += r.user.contributionsCollection.totalCommitContributions;
}

// Public repos you own: stars, count and language sizes.
let after = null;
let repoCount = 0;
let stars = 0;
const langs = new Map();
do {
  const r = await gql(
    `query($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            name isFork stargazerCount
            languages(first: 25, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
          }
        }
      }
    }`,
    { login, after },
  );
  const repos = r.user.repositories;
  repoCount = repos.totalCount;
  for (const repo of repos.nodes) {
    stars += repo.stargazerCount;
    // Forks are other people's code, and this profile repo is just the card script.
    if (repo.isFork || repo.name.toLowerCase() === login.toLowerCase()) continue;
    for (const { size, node } of repo.languages.edges) {
      const l = langs.get(node.name) ?? { name: node.name, color: node.color, size: 0 };
      l.size += size;
      langs.set(node.name, l);
    }
  }
  after = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
} while (after);

const cal = user.contributionsCollection.contributionCalendar;
const out = {
  fetchedAt: new Date().toISOString(),
  login: user.login,
  stats: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: repoCount,
    followers: user.followers.totalCount,
  },
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
  calendar: {
    total: cal.totalContributions,
    weeks: cal.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 }))),
  },
};

await mkdir(new URL('profile/data/', ROOT), { recursive: true });
await writeFile(new URL('profile/data/github.json', ROOT), JSON.stringify(out, null, 2));
console.log(`Dados de ${out.login} salvos: ${commits} commits, ${out.stats.repos} repos, ${cal.totalContributions} contribuições no último ano.`);
