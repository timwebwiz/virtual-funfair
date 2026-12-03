export const PARK_RULES = [
  'Everyone is here to have fun. Do not litter, cut lines, push, or behave rudely.',
  'Respect other visitors, their property, and their experiences. No harassment, bullying, or disruptive behavior. If you have nothing nice to say, say nothing.',
  'Follow instructions from park staff, especially ride operators and security personnel.',
  'Do not damage or tamper with park property, attractions, or facilities.',
  'Follow posted signs and guidelines. Do not enter restricted areas; trespassing may result in immediate removal.',
  'Do not endanger yourself or others, including by throwing objects or running in restricted areas.',
  'Observe park operating hours and attraction closing times.',
  'Do not bring weapons, illegal substances, or other prohibited or dangerous items into the park.',
  'Follow each attraction’s safety instructions and guidelines.',
  'Report unsafe conditions, suspicious activity, and rule violations to park staff promptly.'
];

export function showParkRules(root = document) {
  for (const list of root.querySelectorAll('[data-park-rules]')) {
    list.replaceChildren(...PARK_RULES.map(rule => {
      const item = root.createElement('li');
      item.textContent = rule;
      return item;
    }));
  }
}
