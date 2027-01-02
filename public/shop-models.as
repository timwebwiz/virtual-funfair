// The loader prepends SHOULDERS, HIPS, BUILD and HEIGHT (cm) for the customer being fitted.
// part(group, color, x, y, z, sx, sy, sz, rotation)
//
// Shirt (kind 0) groups: 0 torso rings, 1 sleeve rings (relative to the shoulder pivot),
// 2 chest print rings, 3 collar/hem trim rings, 4 size label.
// Item (kinds 1-4) groups: 0 box, 1 cylinder (sx top, sz bottom radius), 2 sphere.

const float EASE = 0.018;

float root(float value) {
  if (value <= 0) return 0;
  float guess = value + 0.25;
  for (int i = 0; i < 12; i++) guess = 0.5 * (guess + value / guess);
  return guess;
}

float larger(float a, float b) { return a > b ? a : b; }

// Radius of a capsule body part at height y.
float capsule(float y, float centre, float halfLength, float radius) {
  float beyond = (y > centre ? y - centre : centre - y) - halfLength;
  if (beyond <= 0) return radius;
  return root(radius * radius - beyond * beyond);
}

float halfWidth(float y) {
  float width = larger(capsule(y, 1.2, 0.155, 0.22) * SHOULDERS, capsule(y, 0.88, 0.06, 0.18));
  if (y < 0.95) width = larger(width, 0.19 * HIPS);
  return width + EASE;
}

float halfDepth(float y) {
  return larger(capsule(y, 1.2, 0.155, 0.22), capsule(y, 0.88, 0.06, 0.18)) + EASE;
}

void ring(int group, int color, float y, float width, float depth) {
  part(group, color, 0, y, 0, width, 0.01, depth, 0);
}

void shirt() {
  const float hem = 0.83;
  const float neck = 1.555;
  for (int i = 0; i <= 24; i++) {
    float y = hem + (neck - hem) * i / 24;
    ring(0, 0, y, halfWidth(y), halfDepth(y));
  }

  ring(1, 0, 0.07, 0.045, 0.045);
  ring(1, 0, 0.045, 0.075, 0.075);
  ring(1, 0, 0.005, 0.092, 0.092);
  ring(1, 0, -0.08, 0.093, 0.093);
  ring(1, 0, -0.16, 0.09, 0.09);
  ring(1, 1, -0.16, 0.093, 0.093);
  ring(1, 1, -0.19, 0.093, 0.093);

  for (int i = 0; i <= 6; i++) {
    float y = 1.16 + 0.22 * i / 6;
    ring(2, 0, y, halfWidth(y) + 0.004, halfDepth(y) + 0.004);
  }

  ring(3, 1, neck, halfWidth(neck), halfDepth(neck));
  ring(3, 1, hem, halfWidth(hem) + 0.004, halfDepth(hem) + 0.004);

  float score = SHOULDERS * BUILD * HEIGHT / 175;
  int size = score < 0.88 ? 0 : score < 0.96 ? 1 : score < 1.06 ? 2 : score < 1.18 ? 3 : 4;
  float scale = HEIGHT / 175;
  // x = chest width (m), y = length (m), sx = size index + 1
  part(4, 0, 2 * halfWidth(1.2) * BUILD * scale, (neck - hem) * scale, 0, size + 1, 1, 1, 0);
}

void lemonade() {
  part(1, 0, 0, 0.13, 0, 0.09, 0.24, 0.065, 0);
  part(1, 1, 0, 0.255, 0, 0.097, 0.018, 0.097, 0);
  part(1, 2, 0.03, 0.31, 0, 0.009, 0.2, 0.009, -0.25);
  part(1, 3, -0.085, 0.27, 0, 0.055, 0.018, 0.055, 1.2);
  part(0, 4, -0.025, 0.25, 0.02, 0.04, 0.04, 0.04, 0.5);
  part(0, 4, 0.01, 0.255, -0.03, 0.035, 0.035, 0.035, 0.9);
}

void popcorn() {
  for (int i = 0; i < 5; i++) {
    int color = i % 2 == 0 ? 2 : 1;
    float offset = -0.08 + 0.04 * i;
    part(0, color, offset, 0.11, 0.07, 0.04, 0.22, 0.012, 0);
    part(0, color, offset, 0.11, -0.07, 0.04, 0.22, 0.012, 0);
  }
  part(0, 2, -0.1, 0.11, 0, 0.012, 0.22, 0.14, 0);
  part(0, 2, 0.1, 0.11, 0, 0.012, 0.22, 0.14, 0);
  for (int i = 0; i < 26; i++) {
    int column = i % 5;
    int row = (i / 5) % 3;
    float lift = i >= 15 ? 0.035 : 0;
    part(2, i % 3 == 0 ? 3 : 1, -0.072 + 0.036 * column, 0.225 + lift + 0.006 * (i % 4), -0.045 + 0.045 * row, 0.028, 0.025, 0.028, 0);
  }
}

void cottonCandy() {
  part(1, 1, 0, 0.12, 0, 0.012, 0.26, 0.009, 0);
  part(2, 5, 0, 0.31, 0, 0.11, 0.1, 0.11, 0);
  part(2, 5, -0.075, 0.33, 0.02, 0.075, 0.07, 0.075, 0);
  part(2, 5, 0.075, 0.34, -0.02, 0.075, 0.07, 0.075, 0);
  part(2, 5, 0, 0.39, 0.02, 0.085, 0.08, 0.085, 0);
  part(2, 5, 0.035, 0.285, 0.06, 0.07, 0.06, 0.06, 0);
  part(2, 5, -0.035, 0.29, -0.06, 0.07, 0.06, 0.06, 0);
}

void poster() {
  part(0, 1, 0, 0.23, 0, 0.34, 0.44, 0.015, 0);
  part(0, 2, -0.175, 0.23, 0.006, 0.02, 0.46, 0.025, 0);
  part(0, 2, 0.175, 0.23, 0.006, 0.02, 0.46, 0.025, 0);
  part(0, 2, 0, 0.455, 0.006, 0.37, 0.02, 0.025, 0);
  part(0, 2, 0, 0.005, 0.006, 0.37, 0.02, 0.025, 0);
}

// Staff uniform (kind 5) for ride operators and game vendors. Each part is one elliptical ring:
// part(anchor * 100 + surface, material, xCentre, y, zCentre, width, halfSpan, depth, centreAngle)
// Rings sharing a group are lofted into a surface, in order.
// Anchors: 1 torso, 2 each arm, 3 head, 4 each knee.
// Materials: 0 gold cloth, 1 black leather, 2 buckle metal, 3 park logo, 4 "Staff",
// 5 cap slogan, 6 rubber sole, 7 laces, 8 gold trim.
const float PI = 3.14159265;

void arc(int group, int material, float y, float width, float depth, float angle, float span) {
  part(group, material, 0, y, 0, width, span, depth, angle);
}

void band(int group, int material, float y, float width, float depth) {
  arc(group, material, y, width, depth, 0, PI);
}

void torsoBand(int group, int material, float low, float high, int steps, float lift, float angle, float span) {
  for (int i = 0; i <= steps; i++) {
    float y = low + (high - low) * i / steps;
    arc(group, material, y, halfWidth(y) + lift, halfDepth(y) + lift, angle, span);
  }
}

// Cap crown: an ellipsoidal dome, h runs from 0 (headband) to 1 (top).
const float CAP_BASE = 1.805;
const float CAP_RISE = 0.26;
const float CAP_RADIUS = 0.292;

void dome(int group, int material, float h, float lift, float span) {
  float radius = CAP_RADIUS * root(1 - h * h) + lift;
  arc(group, material, CAP_BASE + CAP_RISE * h, radius, radius, 0, span);
}

void cap() {
  for (int i = 0; i <= 10; i++) {
    float rest = 1 - i / 10.0;
    dome(300, 0, 1 - rest * rest, 0, PI);
  }
  // Curved peak, drooping towards its leading edge.
  part(301, 0, 0, 1.818, 0, 0.29, 1.0, 0.29, 0);
  part(301, 0, 0, 1.814, 0, 0.292, 0.95, 0.37, 0);
  part(301, 0, 0, 1.798, 0, 0.275, 0.85, 0.43, 0);
  for (int i = 0; i <= 6; i++) dome(302, 5, 0.08 + 0.46 * i / 6, 0.004, 0.95);
  band(303, 8, CAP_BASE + CAP_RISE - 0.004, 0.035, 0.035);
  band(303, 8, CAP_BASE + CAP_RISE + 0.01, 0.022, 0.022);
  band(303, 8, CAP_BASE + CAP_RISE + 0.014, 0, 0);
}

void boot() {
  // thick lugged sole, closed top and bottom
  part(400, 6, 0, -0.41, 0.05, 0, PI, 0, 0);
  part(400, 6, 0, -0.41, 0.05, 0.097, PI, 0.167, 0);
  part(400, 6, 0, -0.375, 0.05, 0.097, PI, 0.167, 0);
  part(400, 6, 0, -0.375, 0.05, 0, PI, 0, 0);
  // rounded toe and instep rising into the ankle shaft
  part(401, 1, 0, -0.375, 0.05, 0.087, PI, 0.155, 0);
  part(401, 1, 0, -0.34, 0.05, 0.09, PI, 0.154, 0);
  part(401, 1, 0, -0.31, 0.04, 0.087, PI, 0.137, 0);
  part(401, 1, 0, -0.285, 0.015, 0.084, PI, 0.108, 0);
  part(401, 1, 0, -0.265, 0, 0.092, PI, 0.095, 0);
  part(401, 1, 0, -0.2, 0, 0.092, PI, 0.095, 0);
  part(401, 1, 0, -0.19, 0, 0.1, PI, 0.103, 0);
  part(401, 1, 0, -0.175, 0, 0.09, PI, 0.093, 0);
  for (int i = 0; i < 3; i++) {
    float y = -0.255 + 0.022 * i;
    arc(402 + i, 7, y, 0.095, 0.098, 0, 0.4);
    arc(402 + i, 7, y + 0.007, 0.095, 0.098, 0, 0.4);
  }
}

void staffUniform() {
  torsoBand(100, 0, 0.87, 1.555, 24, 0, 0, PI);
  torsoBand(101, 8, 1.53, 1.56, 2, 0.004, 0, PI);
  torsoBand(102, 3, 1.2, 1.335, 5, 0.006, 0, 0.98);
  torsoBand(103, 4, 1.23, 1.37, 5, 0.005, PI, 0.8);
  torsoBand(104, 1, 0.855, 0.915, 3, 0.008, 0, PI);
  torsoBand(105, 2, 0.862, 0.908, 2, 0.015, 0, 0.22);
  torsoBand(106, 1, 0.874, 0.896, 2, 0.018, 0, 0.12);

  band(200, 8, -0.19, 0.095, 0.095);
  band(200, 8, -0.165, 0.095, 0.095);
  band(201, 0, -0.17, 0.092, 0.092);
  band(201, 0, -0.08, 0.093, 0.093);
  band(201, 0, 0.005, 0.092, 0.092);
  band(201, 0, 0.045, 0.075, 0.075);
  band(201, 0, 0.07, 0.045, 0.045);
  band(201, 0, 0.08, 0, 0);

  cap();
  boot();
}

void build(int kind) {
  if (kind == 5) staffUniform();
  else if (kind == 0) shirt();
  else if (kind == 1) lemonade();
  else if (kind == 2) popcorn();
  else if (kind == 3) cottonCandy();
  else if (kind == 4) poster();
}
