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

void build(int kind) {
  if (kind == 0) shirt();
  else if (kind == 1) lemonade();
  else if (kind == 2) popcorn();
  else if (kind == 3) cottonCandy();
  else if (kind == 4) poster();
}
