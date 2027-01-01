'use strict';
const WALK = Object.freeze({minutes:10,speed:4,incline:0});
const EXERCISES = {
  chair: {name:'Chair sit-to-stand',target:'1 × 8',kit:'Sturdy chair against a wall',cue:'Feet hip-width apart. Lean forward, stand tall, then sit down slowly.',alternative:'Use a higher firm seat or a smaller rise.'},
  hinge: {name:'Standing hip hinge',target:'1 × 8',kit:'Body weight · wall behind you',cue:'Stand a short step in front of a wall. Soften your knees, move your hips back to touch the wall, then stand tall.',alternative:'Stand closer to the wall and shorten the movement.'},
  side: {name:'Supported side leg raise',target:'1 × 8 each side',kit:'Stable counter',cue:'Stand tall beside the counter. Keep toes pointing forward, lift one leg a short distance sideways, then lower slowly.',alternative:'Slide your foot sideways along the floor instead.'},
  knee: {name:'Seated knee extension',target:'1 × 8 each side',kit:'Sturdy chair',cue:'Sit upright. Straighten one knee, hold for 2 seconds, then lower slowly. Alternate legs.',alternative:'Use a smaller range of movement.'},
  push: {name:'Wall press-up',target:'1 × 8',kit:'Clear wall',cue:'Place hands at chest height. Step back slightly, bend your elbows towards the wall, then press away.',alternative:'Stand closer to the wall. Or use a padded forearm wall press: gently press into the wall for 5 seconds, 5 times.'},
  row: {name:'Seated light-band row',target:'1 × 8',kit:'Chair · light resistance band',cue:'Sit with both feet flat. Secure an intact band under both midfeet. Draw elbows back beside your ribs, then release slowly. Keep feet down and the band away from your face.',alternative:'Use a lighter band or less tension.'},
  curl: {name:'Light dumbbell curl',target:'1 × 8',kit:'Light dumbbells · chair',cue:'Sit tall with elbows by your sides. Curl the weights towards your shoulders, then lower slowly. Keep wrists straight.',alternative:'Use lighter weights. Do not squeeze the handles tightly.'},
  band: {name:'Forearm band press-out',target:'1 × 8',kit:'Light loop resistance band',cue:'Place the loop around your forearms. Bend elbows to 90 degrees and keep them by your sides. Gently move forearms apart, then return slowly.',alternative:'Use a lighter band and a smaller movement.'},
  // Names retained only so earlier activity records remain readable.
  march:{name:'Seated controlled march'},calf:{name:'Supported heel raise'},balance:{name:'Supported staggered stance'}
};
const STRENGTH = {
  lower:{name:'Lower body',exercises:['chair','hinge','side','knee']},
  upper:{name:'Upper body',exercises:['push','row','curl','band']}
};
const LEGACY_STRENGTH = {
  A:{name:'Previous session A',exercises:['chair','push','row','hinge','march']},
  B:{name:'Previous session B',exercises:['chair','push','row','calf','balance']}
};
const SOURCES = [
  ['NHS · Strength exercises','https://www.nhs.uk/live-well/exercise/strength-exercises/'],
  ['Mayo Clinic · Strength training technique','https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842']
];
