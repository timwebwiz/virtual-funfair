import { NATURE_FEATURES } from './nature-layout.js';

const RANGE = 7;
const ids = ['wildlife', 'pollinators', 'pond'];
const nearFeature = (position, id) => NATURE_FEATURES.some(f => (!id || f.id === id) && Math.hypot(position.x - f.x, position.z - f.z) <= RANGE);
const lessons = [
  'Wildlife needs food, water and shelter. Observe from a distance and leave animals undisturbed.',
  'Bees visit flowers for food and can carry pollen between flowers. Locally native flowers can support pollinators.',
  'Ponds and surrounding vegetation provide habitat. Protect water quality and leave natural shelter in place.'
];

export function createNatureEducation() {
  let tour = -1, workshop = -1, planted = false;
  return {
    exhibit(position) {
      const dist = f => Math.hypot(position.x - f.x, position.z - f.z);
      const closest = NATURE_FEATURES.reduce((best, f) => dist(f) < dist(best) ? f : best);
      return dist(closest) <= RANGE ? lessons[ids.indexOf(closest.id)] : 'Walk up to wildlife, a flower bed or a pond to learn about it.';
    },
    startTour() {
      tour = 1;
      return `Guided tour: ${lessons[0]} Choose Continue tour for the next stop.`;
    },
    continueTour() {
      if (tour < 0) return 'Start the guided tour first.';
      const lesson = lessons[tour];
      tour++;
      if (tour === lessons.length) { tour = -1; return `Guided tour complete: ${lesson}`; }
      return `Guided tour: ${lesson} Choose Continue tour for the next stop.`;
    },
    startWorkshop(position) {
      if (!nearFeature(position, 'pollinators')) return 'Start the pollinator workshop beside a flower bed.';
      workshop = 0;
      return 'Pollinator workshop: watch the bee visiting flowers, then choose Workshop next step to observe it.';
    },
    workshopStep(position) {
      if (workshop < 0) return 'Start the pollinator workshop beside a flower bed first.';
      if (!nearFeature(position, 'pollinators')) return 'Return to a flower bed to continue the workshop.';
      if (workshop === 0) {
        workshop = 1;
        return 'The bee visits flowers for food; pollen can travel between flowers. Choose Workshop next step to plant demonstration flowers.';
      }
      if (workshop === 1) {
        planted = true; workshop = 2;
        return 'Demonstration flowers planted. Choose Workshop next step to learn how to support pollinators.';
      }
      workshop = -1;
      return 'Workshop complete: choose locally native plants suited to your area and provide a variety of flowers. This planting is only a game demonstration.';
    },
    get planted() { return planted; }
  };
}
