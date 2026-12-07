// Golden Boot live commentary: a play-by-play ticker that turns match events
// into broadcast lines. The feed keeps the last few calls with their match
// minute so the HUD can scroll them like a real match centre, and every line
// is picked deterministically from the seeded rng so screenshots repeat.

const LINES = {
  kickoff: [
    'We are under way at the Portside — {home} in teal, {away} ready to press.',
    'The whistle goes and the street league crowd finds its voice.',
  ],
  pass: [
    '{name} keeps it moving, one touch and away.',
    'Neat from {name} — the ball does the running.',
    '{name} threads it on, Portside building patiently.',
  ],
  through: [
    'THROUGH BALL! {name} splits the line and {target} is in behind!',
    'What a pass from {name} — {target} races onto it!',
    '{name} slides it into space, the defence is turned!',
  ],
  shoot: [
    '{name} lets fly from distance!',
    '{name} strikes it — the crowd rises!',
    'Hit first time by {name}!',
  ],
  curl: [
    '{name} bends it with the outside of the boot!',
    'It is curling… {name} has wrapped a foot around that!',
    'Whipped in by {name}, bending away from the keeper!',
  ],
  saveCatch: [
    'Held! {keeper} reads it all the way and gathers cleanly.',
    '{keeper} springs across and CLUTCHES it — superb hands.',
  ],
  saveParry: [
    'PARRIED! {keeper} gets strong wrists to it and turns it wide!',
    '{keeper} flies and pushes it away — what a stop!',
    'Tipped over by {keeper}! The away end cannot believe it.',
  ],
  post: [
    'OFF THE POST! Inches away — the woodwork rattles!',
    'Clang! It smacks the upright and bounces clear!',
  ],
  steal: [
    '{name} nicks it! Clean tackle, and suddenly the break is on.',
    'Won back by {name} — the press pays off!',
  ],
  foul: [
    'Free kick. {name} went in too eagerly there.',
    'The referee blows — {name} caught the man, not the ball.',
  ],
  goal: [
    'GOAL! {name} finishes it and the Portside end erupts!',
    'IT IS IN! {name} wheels away, arms wide — {score}!',
    'Clinical from {name}! The net bulges, {score}!',
  ],
  goalCurl: [
    'A BENDER! {name} curls it into the far corner — unstoppable!',
    'Oh, that is special. {name} bends it round the keeper, {score}!',
  ],
  surge: [
    'The crowd surge is on — {team} sprinting on pure noise!',
    'Listen to that roar! {team} feed off the stands!',
  ],
  halftime: [
    'Half time at the Portside: {score}. Time for oranges and a rethink.',
  ],
  fulltime: [
    'Full time! {score} — the players applaud the travelling fans.',
  ],
  restart: [
    '{team} restart quickly, keeping the tempo high.',
    'Ball back in play — {team} look to build again.',
  ],
  shootoutGoal: [
    '{name} sends the keeper the wrong way — buried!',
    'Cool as you like from {name}, into the corner!',
  ],
  shootoutSave: [
    'SAVED! {keeper} guesses right and beats it away!',
    '{keeper} stands tall — what a shootout stop!',
  ],
  shootoutMiss: [
    'Wide! {name} drags it past the post — agony.',
    'Over the bar! {name} leans back and skies it.',
  ],
};

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    vars && vars[key] !== undefined ? String(vars[key]) : match);
}

export function createCommentary(rng) {
  const feed = [];
  let counter = 0;

  function say(kind, minute, vars) {
    const bank = LINES[kind];
    if (!bank || !bank.length) return null;
    const template = bank[Math.abs(counter + Math.floor(rng.next() * bank.length)) % bank.length];
    counter++;
    const line = { minute: minute || 1, text: fill(template, vars || {}), kind };
    feed.push(line);
    if (feed.length > 14) feed.shift();
    return line;
  }

  function latest() {
    return feed.length ? feed[feed.length - 1] : null;
  }

  function recent(count) {
    return feed.slice(-count);
  }

  function clear() {
    feed.length = 0;
    counter = 0;
  }

  return { say, latest, recent, clear, feed };
}
