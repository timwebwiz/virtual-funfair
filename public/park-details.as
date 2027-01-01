float natureSin(float angle) {
  float a2 = angle * angle;
  return angle * (1.0 - a2 / 6.0 + a2 * a2 / 120.0 - a2 * a2 * a2 / 5040.0 + a2 * a2 * a2 * a2 / 362880.0);
}

float natureCos(float angle) {
  float a2 = angle * angle;
  return 1.0 - a2 / 2.0 + a2 * a2 / 24.0 - a2 * a2 * a2 / 720.0 + a2 * a2 * a2 * a2 / 40320.0;
}

float rideSin(float angle) {
  while (angle > 3.141592654) angle -= 6.283185307;
  while (angle < -3.141592654) angle += 6.283185307;
  if (angle > 1.570796327) angle = 3.141592654 - angle;
  if (angle < -1.570796327) angle = -3.141592654 - angle;
  return natureSin(angle);
}

float rideCos(float angle) {
  return rideSin(angle + 1.570796327);
}

// Chasing-light bulbs. Group 0 is fixed and group 1 moves with the ride. Color indexes the
// six-color light palette, sx..sz is the bulb radius and rotation is the chase position (0..1).
void bulb(int group, int index, float x, float y, float z, float order) {
  part(group, index % 6, x, y, z, 0.11, 0.11, 0.11, order);
}

void bulbLine(int group, int first, int count, float x0, float y0, float z0, float x1, float y1, float z1) {
  for (int i = 0; i < count; i++) {
    float t = float(i) / float(count);
    bulb(group, first + i, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, t);
  }
}

// A horizontal ring; gap skips bulbs within that many radians of +Z (the boarding side).
void bulbRing(int group, int count, float radius, float y, float gap) {
  for (int i = 0; i < count; i++) {
    float t = float(i) / float(count);
    float angle = t * 6.283185307 - 3.141592654;
    if (angle > -gap && angle < gap) continue;
    bulb(group, i, rideSin(angle) * radius, y, rideCos(angle) * radius, t);
  }
}

void buildLights(int kind) {
  if (kind == 52) {
    // The Megasaurus: rim rings and spokes in the turning wheel's local space.
    for (int face = 0; face < 2; face++) {
      for (int i = 0; i < 72; i++) {
        float t = float(i) / 72.0;
        float angle = t * 6.283185307;
        bulb(1, i, rideCos(angle) * 9.72, rideSin(angle) * 9.72, face == 0 ? 0.36 : -0.36, t);
      }
    }
    for (int spoke = 0; spoke < 12; spoke++) {
      float angle = spoke * 0.523598776;
      for (int i = 0; i < 7; i++) {
        float r = 1.8 + i * 1.1;
        bulb(1, i, rideCos(angle) * r, rideSin(angle) * r, 0.16, i / 7.0);
      }
    }
  } else if (kind == 53) {
    // The Prehistoric Parade: big-top eave ring and rib strings up to the finial.
    bulbRing(1, 96, 10.62, 7.55, 0.0);
    for (int rib = 0; rib < 12; rib++) {
      float angle = rib * 0.523598776;
      float x = rideSin(angle), z = rideCos(angle);
      bulbLine(1, rib, 9, x * 10.25, 7.75, z * 10.25, x * 0.35, 13.75, z * 0.35);
    }
  } else if (kind == 54) {
    // Raised platform rides (unit radius): handrail garland and moving deck-edge ring.
    bulbRing(0, 96, 1.02, 1.95, 0.27);
    bulbRing(1, 72, 0.985, 0.09, 0.0);
  } else if (kind == 55) {
    // Park entrance: sign border, pillar strings and gate arch.
    bulbLine(0, 0, 40, -9.4, 9.95, 0.6, 9.4, 9.95, 0.6);
    bulbLine(0, 4, 10, 9.4, 9.95, 0.6, 9.4, 5.3, 0.6);
    bulbLine(0, 2, 40, 9.4, 5.3, 0.6, -9.4, 5.3, 0.6);
    bulbLine(0, 0, 10, -9.4, 5.3, 0.6, -9.4, 9.95, 0.6);
    for (int side = -1; side <= 1; side += 2)
      bulbLine(0, side + 1, 14, side * 10.0, 0.5, 0.72, side * 10.0, 5.7, 0.72);
    for (int i = 0; i <= 36; i++) {
      float t = i / 36.0;
      float angle = t * 3.141592654;
      bulb(0, i, -rideCos(angle) * 5.15, 2.6 + rideSin(angle) * 2.45, 0.92, t);
    }
  } else if (kind == 56) {
    // Midway game attractions: a lit arch around the booth.
    bulbLine(0, 0, 11, -1.05, 0.2, 0, -1.05, 3.0, 0);
    bulbLine(0, 2, 9, -1.05, 3.0, 0, 1.05, 3.0, 0);
    bulbLine(0, 4, 11, 1.05, 3.0, 0, 1.05, 0.2, 0);
  } else if (kind == 57) {
    // Midway stage: proscenium and front apron.
    bulbLine(0, 0, 18, -4.75, 0.8, 2.42, -4.75, 5.4, 2.42);
    bulbLine(0, 2, 32, -4.75, 5.4, 2.42, 4.75, 5.4, 2.42);
    bulbLine(0, 4, 18, 4.75, 5.4, 2.42, 4.75, 0.8, 2.42);
    bulbLine(0, 1, 34, 4.9, 0.55, 2.36, -4.9, 0.55, 2.36);
  } else if (kind == 58) {
    // Food tents: scalloped octagon eave.
    for (int side = 0; side < 8; side++) {
      float a = side * 0.785398163, b = (side + 1) * 0.785398163;
      for (int i = 0; i < 10; i++) {
        float t = i / 10.0;
        bulb(0, i, (rideSin(a) + (rideSin(b) - rideSin(a)) * t) * 5.12, 3.12 - 0.22 * rideSin(t * 3.141592654),
             (rideCos(a) + (rideCos(b) - rideCos(a)) * t) * 5.12, (side + t) / 8.0);
      }
    }
  } else if (kind == 59) {
    // Default for any other ride (unit half-width): corner columns and swagged garlands.
    for (int side = 0; side < 4; side++) {
      float x0 = (side == 0 || side == 3) ? -1.0 : 1.0, z0 = side < 2 ? 1.0 : -1.0;
      float x1 = side < 2 ? 1.0 : -1.0, z1 = (side == 1 || side == 2) ? -1.0 : 1.0;
      bulbLine(0, side, 14, x0, 0.25, z0, x0, 3.6, z0);
      for (int i = 0; i < 28; i++) {
        float t = i / 28.0;
        bulb(0, i, x0 + (x1 - x0) * t, 3.6 - 0.45 * rideSin(t * 3.141592654), z0 + (z1 - z0) * t, (side + t) / 4.0);
      }
    }
  } else if (kind == 60) {
    // Animation patterns sampled over one wave: x = phase, y = brightness, sx = waves per string,
    // sy = strings travelled per second, sz = seconds shown. Colors: comet, marquee, rainbow wave.
    for (int i = 0; i <= 32; i++) {
      float u = i / 32.0;
      float comet = (1.0 - u) * (1.0 - u) * (1.0 - u);
      if (i == 32) comet = 1.0;
      float pulse = 0.5 + 0.5 * rideCos(u * 6.283185307);
      part(0, 0, u, 0.22 + 0.78 * comet, 0, 6.0, 0.14, 8.0, 0);
      part(0, 1, u, 0.22 + 0.78 * pulse * pulse * pulse, 0, 10.0, 0.1, 8.0, 0);
      part(0, 2, u, 0.45 + 0.55 * pulse, 0, 2.0, 0.3, 8.0, 0);
    }
  }
}

void build(int kind) {
  if (kind == 61) {
    // Monthly samples: month, leaf retention, autumn colour, bloom, grass growth,
    // snow cover and fallen leaves. JavaScript interpolates between these samples.
    part(0, 0, 0, 0.08, 0.0, 0.02, 0.22, 1.0, 0.05);
    part(0, 0, 1, 0.08, 0.0, 0.03, 0.25, 1.0, 0.02);
    part(0, 0, 2, 0.18, 0.0, 0.18, 0.48, 0.65, 0.01);
    part(0, 0, 3, 0.55, 0.0, 0.72, 0.75, 0.08, 0.0);
    part(0, 0, 4, 0.88, 0.0, 1.0, 0.95, 0.001, 0.0);
    part(0, 0, 5, 1.0, 0.0, 0.95, 1.0, 0.001, 0.0);
    part(0, 0, 6, 1.0, 0.0, 0.90, 1.0, 0.001, 0.0);
    part(0, 0, 7, 1.0, 0.0, 0.78, 0.95, 0.001, 0.0);
    part(0, 0, 8, 0.95, 0.30, 0.52, 0.85, 0.001, 0.08);
    part(0, 0, 9, 0.72, 1.0, 0.20, 0.65, 0.001, 0.65);
    part(0, 0, 10, 0.27, 0.85, 0.05, 0.38, 0.15, 1.0);
    part(0, 0, 11, 0.08, 0.10, 0.02, 0.23, 0.85, 0.35);
    return;
  }
  if (kind >= 52 && kind <= 60) {
    buildLights(kind);
    return;
  }
  if (kind == 0) {
    for (int layer = 0; layer < 2; layer++) {
      float ox = layer * 0.08, oz = layer * -0.06;
      part(0, 0, ox, 0.23, oz, 0.045, 0.23, 0.035, 0);
      part(0, 1, -0.10 + ox, 0.20, oz, 0.04, 0.21, 0.03, 0.35);
      part(0, 2, 0.10 + ox, 0.21, oz, 0.04, 0.22, 0.03, -0.35);
      part(0, 1, 0.02 + ox, 0.17, 0.08 + oz, 0.035, 0.18, 0.03, 0.18);
      part(0, 2, -0.06 + ox, 0.15, -0.07 + oz, 0.035, 0.16, 0.03, -0.5);
      part(0, 0, 0.07 + ox, 0.19, -0.05 + oz, 0.04, 0.2, 0.03, 0.5);
      part(0, 1, -0.02 + ox, 0.13, 0.1 + oz, 0.03, 0.14, 0.03, -0.2);
      part(0, 2, 0.12 + ox, 0.14, 0.06 + oz, 0.03, 0.15, 0.03, 0.3);
      for (int row = 0; row < 4; row++) {
        for (int column = 0; column < 4; column++) {
          int variation = (row * row + column * column) % 3;
          int color = (row + column + 4) % 3;
          float height = 0.15 + variation * 0.03;
          float width = 0.065 + variation * 0.008;
          float lean = (column - row) * 0.10;
          part(0, color, (column - 1.5) * 0.27 + ox, height, (row - 1.5) * 0.27 + oz, width, height, width * 0.7, lean);
        }
      }
    }
  } else if (kind == 1 || kind == 38) {
    float layer = kind == 38 ? 1.0 : 0.0;
    for (int b = 0; b < 10; b++) {
      float angle = (b - 5) * 0.60 + (b % 4) * 0.07 + layer * 0.22;
      float dx = natureCos(angle), dz = natureSin(angle);
      for (int step = 1; step <= 3; step++) {
        float distance = step * (0.32 + (b % 3) * 0.025);
        float y = 1.9 + step * 0.25 + (b % 3) * 0.11 + layer * 0.09;
        part(0, 0, dx * distance, y, dz * distance, 0.07, 0.22, 0.07, -dx * 0.8);
        for (int leaf = 0; leaf < 7; leaf++) {
          float a = (leaf - 3) * 0.85 + (b % 2) * 0.12;
          float spread = 0.18 + (leaf % 3) * 0.07;
          part(0, 1 + (b + step + leaf) % 3, dx * distance + natureCos(a) * spread,
            y + (leaf % 4) * 0.14 + (b % 4) * 0.04, dz * distance + natureSin(a) * spread,
            0.13 + (leaf % 3) * 0.02, 0.20 + (b % 3) * 0.025, 0.065, natureCos(a) * 1.0);
        }
      }
    }
    for (int b = 0; b < 12; b++) {
      float angle = (b - 6) * 0.48 + (b % 3) * 0.055 + layer * 0.18;
      float dx = natureCos(angle), dz = natureSin(angle);
      for (int step = 1; step <= 4; step++) {
        float distance = step * (0.32 + (b % 4) * 0.025);
        float y = 3.1 + step * 0.22 + (b % 4) * 0.14 + layer * 0.09;
        part(0, 0, dx * distance, y, dz * distance, 0.08, 0.24, 0.08, -dx * 0.7);
        for (int leaf = 0; leaf < 10; leaf++) {
          float a = (leaf - 5) * 0.6 + (b % 3) * 0.08;
          float spread = 0.22 + (leaf % 3) * 0.07;
          part(0, 1 + (b + step + leaf) % 3, dx * distance + natureCos(a) * spread,
            y + 0.05 + (leaf % 4) * 0.16 + (b % 4) * 0.04, dz * distance + natureSin(a) * spread,
            0.13 + (leaf % 3) * 0.02, 0.20 + (b % 3) * 0.025, 0.065, natureCos(a) * 1.0);
        }
      }
    }
    for (int b = 0; b < 12; b++) {
      float angle = (b - 6) * 0.48 + (b % 4) * 0.06 + layer * 0.18;
      float dx = natureCos(angle), dz = natureSin(angle);
      for (int leaf = 0; leaf < 12; leaf++) {
        float distance = 0.25 + (leaf % 4) * 0.28;
        part(0, 1 + (b + leaf) % 3, dx * distance,
          4.25 + (leaf / 4) * 0.36 + (b % 4) * 0.11 - (leaf % 4) * 0.13 + layer * 0.09, dz * distance,
          0.14 + (leaf % 3) * 0.02, 0.21 + (b % 3) * 0.02, 0.07, dx * 0.8);
      }
    }
  } else if (kind == 2) {
    part(0, 0, -1.1, 0.15, -0.9, 0.65, 0.012, 0.045, 0);
    part(0, 1, 0.35, 0.15, -1.35, 0.85, 0.012, 0.04, 0);
    part(0, 0, -0.5, 0.15, 0.15, 0.50, 0.012, 0.04, 0);
    part(0, 1, 1.05, 0.15, 0.55, 0.60, 0.012, 0.04, 0);
    part(0, 0, -0.35, 0.15, 1.35, 0.75, 0.012, 0.045, 0);
  } else if (kind == 3) {
    part(0, 0, -0.09, 1.43, 0.20, 0.10, 0.025, 0.035, -0.35);
    part(0, 0, 0.09, 1.43, 0.20, 0.10, 0.025, 0.035, 0.35);
    for (int i = 0; i < 3; i++)
      part(0, 1, 0, 1.28 - i * 0.09, 0.245, 0.013, 0.013, 0.008, 0);
    part(0, 0, -0.12, 1.10, 0.195, 0.012, 0.12, 0.01, -0.12);
    part(0, 0, 0.12, 1.10, 0.195, 0.012, 0.12, 0.01, 0.12);
  } else if (kind == 4) {
    part(0, 0, 0, 0, 0.34, 0.55, 0.55, 0.15, 0);
    part(0, 1, 0, 0, 0.50, 0.28, 0.28, 0.08, 0);
    part(0, 1, 9.25, 0, 0.15, 0.25, 0.25, 0.12, 0);
    part(0, 1, -9.25, 0, 0.15, 0.25, 0.25, 0.12, 0);
    part(0, 1, 0, 9.25, 0.15, 0.25, 0.25, 0.12, 0);
    part(0, 1, 0, -9.25, 0.15, 0.25, 0.25, 0.12, 0);
    // Sculpted dinosaur profile and dorsal plates on the wheel hub.
    part(0, 0, 0, 0.05, 0.56, 1.05, 0.52, 0.16, 0);
    part(0, 0, 0.72, 0.36, 0.58, 0.55, 0.38, 0.17, 0.25);
    part(0, 1, 1.12, 0.31, 0.76, 0.42, 0.16, 0.08, 0);
    part(0, 1, 0.75, 0.48, 0.77, 0.08, 0.08, 0.04, 0);
    for (int i = 0; i < 4; i++)
      part(0, 1, -0.75 + i * 0.35, 0.57, 0.57, 0.11, 0.28, 0.12, -0.2);
  } else if (kind == 5) {
    part(0, 0, 0, 7.7, 0, 0.35, 0.38, 0.35, 0);
    part(0, 1, 5.4, 4.65, 0, 0.35, 0.20, 0.30, 0);
    part(0, 1, -5.4, 4.65, 0, 0.35, 0.20, 0.30, 0);
    part(0, 1, 0, 4.65, 5.4, 0.30, 0.20, 0.35, 0);
    part(0, 1, 0, 4.65, -5.4, 0.30, 0.20, 0.35, 0);
  }
  else if (kind == 6) {
    // Tail plume fan
    for (int i = 0; i < 7; i++) {
      part(0, i % 2, -0.2 + i * 0.067, 0.98 + (i % 3) * 0.04, -0.38, 0.05, 0.34, 0.04, 0.55 - i * 0.18);
    }
    // Feather tufts on the cheeks
    part(0, 1, -0.3, 2.46, 0.05, 0.06, 0.17, 0.05, 0.5);
    part(0, 0, 0.3, 2.46, 0.05, 0.06, 0.17, 0.05, -0.5);
    part(0, 1, -0.33, 2.36, 0.05, 0.05, 0.14, 0.04, 0.8);
    part(0, 0, 0.33, 2.36, 0.05, 0.05, 0.14, 0.04, -0.8);
  } else if (kind == 7) {
    // Wing feathers for the right wing; mirrored for the left wing
    for (int i = 0; i < 5; i++)
      part(0, i % 2, 0.12 + i * 0.06, -0.3 - i * 0.02, 0.1, 0.06, 0.3 - i * 0.02, 0.03, 0.3 + i * 0.12);
  } else if (kind == 8) {
    // Jurassic gate piers and a rounded, segmented stone arch.
    for (int i = 0; i < 4; i++) {
      float y = 0.5 + i * 0.82;
      part(0, i % 2, -5.15, y, 0, 0.72, 0.54, 0.62, 0);
      part(0, i % 2, 5.15, y, 0, 0.72, 0.54, 0.62, 0);
    }
    part(0, 2, -5.15, 3.95, 0, 0.9, 0.22, 0.76, 0);
    part(0, 2, 5.15, 3.95, 0, 0.9, 0.22, 0.76, 0);
    part(0, 1, -5.15, 2.65, 0.46, 0.42, 0.32, 0.24, 0);
    part(0, 1, 5.15, 2.65, 0.46, 0.42, 0.32, 0.24, 0);
    part(0, 2, -5.15, 3.12, 0.42, 0.16, 0.55, 0.18, -0.3);
    part(0, 2, 5.15, 3.12, 0.42, 0.16, 0.55, 0.18, 0.3);
    part(0, 0, -5.3, 3.28, 0.5, 0.12, 0.08, 0.07, 0);
    part(0, 0, 5.3, 3.28, 0.5, 0.12, 0.08, 0.07, 0);

    part(0, 0, -4.15, 3.05, 0, 0.66, 0.42, 0.42, -0.35);
    part(0, 0, -3.35, 3.78, 0, 0.66, 0.42, 0.42, -0.52);
    part(0, 0, -2.5, 4.34, 0, 0.66, 0.42, 0.42, -0.55);
    part(0, 0, -1.65, 4.72, 0, 0.66, 0.42, 0.42, -0.36);
    part(0, 0, -0.82, 4.92, 0, 0.66, 0.42, 0.42, -0.16);
    part(0, 0, 0, 4.98, 0, 0.66, 0.42, 0.42, 0);
    part(0, 0, 0.82, 4.92, 0, 0.66, 0.42, 0.42, 0.16);
    part(0, 0, 1.65, 4.72, 0, 0.66, 0.42, 0.42, 0.36);
    part(0, 0, 2.5, 4.34, 0, 0.66, 0.42, 0.42, 0.55);
    part(0, 0, 3.35, 3.78, 0, 0.66, 0.42, 0.42, 0.52);
    part(0, 0, 4.15, 3.05, 0, 0.66, 0.42, 0.42, 0.35);

    // Fossil medallion and rib-like gold details frame the entry.
    part(0, 2, 0, 5.02, 0.38, 0.75, 0.48, 0.22, 0);
    part(0, 1, 0, 5.02, 0.57, 0.3, 0.2, 0.12, 0);
    part(0, 2, -3.35, 2.35, 0.48, 0.09, 0.24, 0.08, -0.3);
    part(0, 2, -2.7, 2.35, 0.48, 0.09, 0.24, 0.08, 0.3);
    part(0, 2, 2.7, 2.35, 0.48, 0.09, 0.24, 0.08, -0.3);
    part(0, 2, 3.35, 2.35, 0.48, 0.09, 0.24, 0.08, 0.3);
  } else if (kind == 10) {
    // Capsule shell, upholstered seat, floor, and illuminated fossil accents.
    part(1, 0, 0, 0, 0, 0.95, 1.35, 1.15, 0);
    part(0, 1, 0, -0.56, 0, 1.30, 0.10, 0.62, 0);
    part(0, 2, 0, -0.38, -0.25, 1.05, 0.14, 0.40, 0);
    part(0, 2, 0, -0.12, -0.57, 1.05, 0.42, 0.10, 0);
    part(0, 3, -1.32, 0, 0, 0.09, 0.36, 0.36, 0);
    part(0, 3, 1.32, 0, 0, 0.09, 0.36, 0.36, 0);
  } else if (kind == 11) {
    // Groups: body, head, lower jaw, tail. Head and tail use separate pivots.
    part(0, 0, 0, 1.65, 0, 0.85, 0.80, 1.25, 0);
    part(0, 1, 0, 1.38, 0.55, 0.62, 0.38, 0.75, 0);
    for (int side = -1; side <= 1; side += 2) {
      for (int leg = -1; leg <= 1; leg += 2) {
        part(0, 0, side * 0.62, 0.67, leg * 0.60, 0.30, 0.65, 0.34, side * 0.1);
        part(0, 1, side * 0.63, 0.16, leg * 0.60 + 0.16, 0.35, 0.18, 0.45, 0);
        for (int claw = -1; claw <= 1; claw++)
          part(0, 2, side * 0.63 + claw * 0.15, 0.12, leg * 0.60 + 0.52, 0.06, 0.07, 0.13, 0);
      }
    }
    for (int i = 0; i < 6; i++)
      part(0, 1, 0, 2.40 + (i % 2) * 0.08, -0.85 + i * 0.32, 0.14, 0.32, 0.19, 0);
    part(1, 0, 0, 0, 0.12, 0.56, 0.47, 0.72, 0);
    part(1, 1, 0, -0.05, 0.65, 0.48, 0.25, 0.56, 0);
    for (int side = -1; side <= 1; side += 2) {
      part(1, 2, side * 0.39, 0.20, 0.49, 0.16, 0.15, 0.07, 0);
      part(1, 3, side * 0.40, 0.21, 0.55, 0.075, 0.075, 0.04, 0);
      part(1, 4, side * 0.39, 0.22, 0.585, 0.025, 0.025, 0.02, 0);
      part(1, 2, side * 0.42, 0.42, -0.08, 0.12, 0.30, 0.12, side * -0.22);
      for (int tooth = 0; tooth < 4; tooth++)
        part(1, 2, side * 0.36, -0.19, 0.33 + tooth * 0.22, 0.055, 0.10, 0.055, 0);
    }
    part(2, 0, 0, -0.08, 0.35, 0.46, 0.14, 0.68, 0);
    part(2, 2, 0, 0.03, 0.40, 0.38, 0.04, 0.49, 0);
    part(3, 0, 0, 0, -0.75, 0.46, 0.40, 0.95, 0);
    part(3, 1, 0, 0.05, -1.55, 0.20, 0.20, 0.55, 0);
  } else if (kind == 12) {
    // Layered rock, fossil bones, ferns and blue luminous details.
    part(0, 0, 0, 0.35, 0, 2.4, 0.35, 1.9, 0);
    part(0, 0, -1.55, 0.78, -0.45, 0.85, 0.80, 0.75, 0.2);
    part(0, 1, 1.38, 0.67, -0.62, 0.95, 0.65, 0.65, -0.2);
    part(0, 1, -0.2, 0.52, -1.18, 1.0, 0.55, 0.65, 0.1);
    part(0, 4, 0.5, 0.71, -1.15, 0.70, 0.10, 0.10, 0.3);
    for (int i = 0; i < 4; i++)
      part(0, 4, 0.10 + i * 0.27, 0.79, -1.10, 0.08, 0.30, 0.07, -0.6 + i * 0.15);
    for (int side = -1; side <= 1; side += 2) {
      part(0, 2, side * 1.5, 0.78, 0.8, 0.11, 0.58, 0.11, 0);
      for (int leaf = -2; leaf <= 2; leaf++)
        part(0, 3, side * 1.5 + leaf * 0.20, 1.22 - (leaf < 0 ? -leaf : leaf) * 0.08, 0.8, 0.12, 0.43, 0.13, -leaf * 0.35);
      part(0, 5, side * 1.85, 0.38, 0.9, 0.10, 0.12, 0.10, 0);
    }
  } else if (kind >= 13 && kind <= 15) {
    // Rider-facing herbivore models: stegosaurus, triceratops, and sauropod.
    part(0, 0, 0, -0.22, 0, 0.8, 0.64, 1.18, 0);
    part(0, 1, 0, -0.42, 0.05, 0.63, 0.35, 0.92, 0);
    for (int side = -1; side <= 1; side += 2) {
      for (int leg = -1; leg <= 1; leg += 2) {
        part(0, 0, side * 0.55, -0.87, leg * 0.68, 0.25, 0.65, 0.27, 0);
        part(0, 1, side * 0.55, -1.32, leg * 0.72 + 0.1, 0.29, 0.16, 0.34, 0);
      }
    }
    part(0, 0, 0, -0.33, -1.25, 0.44, 0.38, 0.80, 0);
    part(0, 0, 0, -0.23, -1.9, 0.20, 0.20, 0.60, 0);
    if (kind == 13) {
      part(0, 0, 0, -0.18, 1.15, 0.40, 0.35, 0.55, 0);
      part(0, 1, 0, -0.22, 1.58, 0.32, 0.23, 0.38, 0);
      for (int side = -1; side <= 1; side += 2)
        part(0, 2, side * 0.23, -0.12, -2.35, 0.08, 0.32, 0.08, side * -0.7);
    } else if (kind == 14) {
      part(0, 0, 0, 0.05, 1.03, 0.75, 0.65, 0.26, 0);
      part(0, 0, 0, -0.20, 1.38, 0.56, 0.42, 0.58, 0);
      part(0, 2, 0, -0.35, 1.90, 0.30, 0.20, 0.18, 0);
    } else {
      part(0, 0, 0, 0.35, 1.15, 0.36, 0.95, 0.42, 0.25);
      part(0, 0, 0, 1.15, 1.40, 0.30, 0.72, 0.34, 0.15);
      part(0, 0, 0, 1.75, 1.70, 0.33, 0.28, 0.55, 0);
      part(0, 1, 0, 1.64, 2.08, 0.28, 0.16, 0.27, 0);
    }
    for (int side = -1; side <= 1; side += 2)
      part(0, 3, side * 0.30, kind == 15 ? 1.83 : 0.04, kind == 15 ? 1.84 : 1.48, 0.06, 0.06, 0.06, 0);
  } else if (kind == 16) {
    // Banana trunk, broad leaves and trailing vines, with elephant leaves and ferns at its base.
    part(0, 0, 0, 2.1, 0, 0.30, 2.1, 0.30, 0);
    for (int i = -2; i <= 2; i++) {
      part(0, 1, i * 0.55, 4.1 - (i * i) * 0.08, 0, 0.45, 1.45, 0.14, -i * 0.38);
      part(0, 2, i * 0.47, 3.0 - (i * i) * 0.10, 0.12, 0.04, 0.85, 0.04, i * 0.12);
      part(0, 1, i * 0.24, 0.75, 0.55, 0.27, 0.70, 0.10, -i * 0.3);
      part(0, 2, i * 0.27, 0.40, -0.60, 0.10, 0.42, 0.10, -i * 0.35);
    }
    part(0, 1, 0, 4.15, 1.1, 0.4, 0.15, 1.4, 0);
    part(0, 1, 0, 4.15, -1.1, 0.4, 0.15, 1.4, 0);
  } else if (kind == 17) {
    // Fallen log bench and its raised, flattened seat.
    part(0, 0, 0, -0.50, 0, 0.75, 0.55, 1.15, 0);
    part(0, 1, 0, -0.02, 0, 0.63, 0.10, 0.90, 0);
    part(0, 1, 0, -0.50, 1.14, 0.56, 0.42, 0.05, 0);
    part(0, 1, 0, -0.50, -1.14, 0.56, 0.42, 0.05, 0);
  } else if (kind == 18) {
    // Stone edging and a low central island on the rotating platform.
    part(0, 0, 0, 0.28, 0, 4.2, 0.25, 4.2, 0);
    for (int i = -2; i <= 2; i++) {
      part(0, 1, i * 3.8, 0.12, -9.1 + (i * i) * 0.45, 0.8, 0.30, 0.45, 0);
      part(0, 1, i * 3.8, 0.12, 9.1 - (i * i) * 0.45, 0.8, 0.30, 0.45, 0);
      part(0, 1, -9.1 + (i * i) * 0.45, 0.12, i * 3.8, 0.45, 0.30, 0.8, 0);
      part(0, 1, 9.1 - (i * i) * 0.45, 0.12, i * 3.8, 0.45, 0.30, 0.8, 0);
    }
  } else if (kind == 20) {
    // Sculpted lower egg, stripes, wings and antennae; seats are mounted above the shell.
    part(0, 0, 0, 0.62, 0, 2.0, 0.72, 2.0, 0);
    part(0, 1, 0, 0.72, 0, 2.02, 0.27, 2.02, 0);
    part(0, 0, 0, 0.92, 0, 1.94, 0.26, 1.94, 0);
    for (int side = -1; side <= 1; side += 2) {
      part(0, 0, side * 1.7, 1.8, 0, 0.28, 1.65, 1.0, side * 0.14);
      part(0, 1, side * 1.78, 1.25, 0, 0.23, 0.25, 1.02, 0);
      part(0, 2, side * 1.85, 1.08, -0.5, 0.72, 0.12, 0.45, side * 0.25);
      part(0, 1, side * 0.42, 2.05, -1.65, 0.06, 0.55, 0.06, side * -0.25);
      part(0, 1, side * 0.55, 2.55, -1.65, 0.13, 0.13, 0.13, 0);
      part(0, 1, side * 0.55, 1.1, 1.72, 0.16, 0.2, 0.09, 0);
    }
  } else if (kind == 21) {
    part(0, 0, 0, 0.65, 0, 0.08, 0.65, 0.08, 0);
    part(0, 1, -0.3, 0.95, 0, 0.35, 0.15, 0.22, 0.4);
    part(0, 1, 0.3, 0.95, 0, 0.35, 0.15, 0.22, -0.4);
    part(0, 1, 0, 1.2, -0.25, 0.22, 0.14, 0.35, 0);
    part(0, 1, 0, 1.2, 0.25, 0.22, 0.14, 0.35, 0);
    part(0, 2, 0, 1.2, 0, 0.2, 0.18, 0.2, 0);
  } else if (kind == 19) {
    // Tented top. Groups: 1 canopy wedge, 2 pole, 3 finial, 4 valance wedge.
    // Colors: maroon, gold, black, cream. Wedge sx = eave radius / 10, sy = peak height / 10,
    // rotation = start angle (x = sin, z = cos); poles attach the eave to the platform edge.
    for (int i = 0; i < 12; i++) {
      float angle = i * 0.5235988;
      part(1, i % 2, 0, 0, 0, 1.04, 1.35, 1, angle);
      part(4, (i + 1) % 2 * 2, 0, 0, 0, 1.04, 0.09, 1, angle);
    }
    part(2, 1, 0.000, 3.75, 10.400, 0.14, 7.5, 0.14, 0);
    part(2, 1, 5.200, 3.75, 9.007, 0.14, 7.5, 0.14, 0);
    part(2, 1, 9.007, 3.75, 5.200, 0.14, 7.5, 0.14, 0);
    part(2, 1, 10.400, 3.75, 0.000, 0.14, 7.5, 0.14, 0);
    part(2, 1, 9.007, 3.75, -5.200, 0.14, 7.5, 0.14, 0);
    part(2, 1, 5.200, 3.75, -9.007, 0.14, 7.5, 0.14, 0);
    part(2, 1, 0.000, 3.75, -10.400, 0.14, 7.5, 0.14, 0);
    part(2, 1, -5.200, 3.75, -9.007, 0.14, 7.5, 0.14, 0);
    part(2, 1, -9.007, 3.75, -5.200, 0.14, 7.5, 0.14, 0);
    part(2, 1, -10.400, 3.75, -0.000, 0.14, 7.5, 0.14, 0);
    part(2, 1, -9.007, 3.75, 5.200, 0.14, 7.5, 0.14, 0);
    part(2, 1, -5.200, 3.75, 9.007, 0.14, 7.5, 0.14, 0);
    part(3, 1, 0, 13.9, 0, 0.45, 0.45, 0.45, 0);
  } else if (kind == 22) {
    // Spider body and face.
    part(0, 0, 0, 0, -0.5, 2.2, 1.15, 2.5, 0);
    part(0, 1, 0, 0.15, 1.55, 1.35, 0.85, 1.25, 0);
    for (int i = -2; i <= 2; i++)
      part(0, 2, i * 0.42, 0.55, 2.42, 0.14, 0.14, 0.12, 0);
    for (int side = -1; side <= 1; side += 2)
      part(0, 2, side * 0.75, -0.35, 2.35, 0.12, 0.45, 0.12, side * 0.35);
  } else if (kind == 23) {
    // One jointed radial leg, extending along the local X axis.
    part(0, 0, 2.0, 0.45, 0, 2.0, 0.22, 0.22, 0.15);
    part(0, 1, 4.7, 0.25, 0, 2.7, 0.18, 0.18, -0.14);
    part(0, 2, 4.0, 0.72, 0, 0.35, 0.35, 0.35, 0);
  } else if (kind == 24) {
    // Oval open-topped car and raised sides.
    part(0, 0, 0, -0.15, 0, 1.3, 0.38, 0.95, 0);
    part(0, 1, 0, 0.18, -0.75, 1.1, 0.5, 0.18, 0);
    part(0, 1, -1.05, 0.15, 0, 0.18, 0.42, 0.65, 0);
    part(0, 1, 1.05, 0.15, 0, 0.18, 0.42, 0.65, 0);
  } else if (kind == 25) {
    // Small animatronic spider.
    part(0, 0, 0, 0.18, 0, 0.3, 0.18, 0.36, 0);
    part(0, 1, 0, 0.18, 0.32, 0.2, 0.14, 0.2, 0);
    for (int side = -1; side <= 1; side += 2)
      for (int leg = 0; leg < 4; leg++)
        part(0, 0, side * 0.32, 0.12, -0.24 + leg * 0.16, 0.36, 0.045, 0.045, side * -0.2);
  } else if (kind == 26) {
    // Smooth displacement and speed envelope samples for one synchronized cycle.
    for (int i = 0; i <= 100; i++) {
      float u = i / 100.0;
      float travel = u * u * u * (10.0 + u * (-15.0 + 6.0 * u));
      float speed = 16.0 * u * u * (1.0 - u) * (1.0 - u);
      part(0, 0, u, travel, speed, 1, 1, 1, 0);
    }
  } else if (kind == 27) {
    // Bumblebee's eased travel, normalized speed and speed derivative.
    for (int i = 0; i <= 100; i++) {
      float u = i / 100.0;
      float travel = u * u * u * (10.0 + u * (-15.0 + 6.0 * u));
      float speed = 16.0 * u * u * (1.0 - u) * (1.0 - u);
      float speedSlope = 32.0 * u * (1.0 - u) * (1.0 - 2.0 * u);
      part(0, 0, u, travel, speed, 1, 1, 1, speedSlope);
    }
  } else if (kind == 28) {
    // Radial profile for an open cup, from foot to lip and back to the inner floor.
    part(0, 0, 0.00, 0.18, 0, 1, 1, 1, 0);
    part(0, 0, 0.85, 0.18, 0, 1, 1, 1, 0);
    part(0, 0, 1.12, 0.35, 0, 1, 1, 1, 0);
    part(0, 0, 1.42, 1.45, 0, 1, 1, 1, 0);
    part(0, 0, 1.30, 1.45, 0, 1, 1, 1, 0);
    part(0, 0, 1.00, 0.42, 0, 1, 1, 1, 0);
    part(0, 0, 0.00, 0.42, 0, 1, 1, 1, 0);
  } else if (kind == 29) {
    // Floral appliques and a looping handle for each oversized cup.
    part(0, 0, 0, 0.95, 1.31, 0.12, 0.12, 0.08, 0);
    part(0, 1, 0.93, 0.95, 0.93, 0.10, 0.12, 0.10, 0);
    part(0, 0, 1.31, 0.95, 0, 0.08, 0.12, 0.12, 0);
    part(0, 1, 0.93, 0.95, -0.93, 0.10, 0.12, 0.10, 0);
    part(0, 0, 0, 0.95, -1.31, 0.12, 0.12, 0.08, 0);
    part(0, 1, -0.93, 0.95, -0.93, 0.10, 0.12, 0.10, 0);
    part(0, 0, -1.31, 0.95, 0, 0.08, 0.12, 0.12, 0);
    part(0, 1, -0.93, 0.95, 0.93, 0.10, 0.12, 0.10, 0);
    part(0, 1, 1.52, 1.02, 0, 0.38, 0.09, 0.09, 0.65);
    part(0, 1, 1.52, 0.45, 0, 0.38, 0.09, 0.09, -0.65);
    part(0, 1, 1.79, 0.73, 0, 0.09, 0.35, 0.09, 0);
  } else if (kind == 30) {
    // Chester: striped body, pointed ears, eyes and a wide grin.
    part(0, 0, 0, 0.65, 0, 0.65, 0.55, 0.48, 0);
    part(0, 1, 0, 1.28, 0, 0.65, 0.48, 0.42, 0);
    for (int side = -1; side <= 1; side += 2) {
      part(0, 1, side * 0.48, 1.65, 0, 0.18, 0.36, 0.16, side * -0.35);
      part(0, 2, side * 0.25, 1.4, 0.38, 0.12, 0.10, 0.06, 0);
    }
    part(0, 2, 0, 1.05, 0.41, 0.43, 0.11, 0.06, 0);
    part(0, 1, 0.7, 0.72, -0.1, 0.65, 0.13, 0.13, 0.7);
  } else if (kind == 31) {
    // Mad Hatter: coat, head, oversized hat and hatband.
    part(0, 0, 0, 0.75, 0, 0.45, 0.65, 0.3, 0);
    part(0, 1, 0, 1.65, 0, 0.32, 0.38, 0.3, 0);
    part(0, 2, 0, 2.03, 0, 0.68, 0.10, 0.5, 0);
    part(0, 2, 0, 2.45, 0, 0.45, 0.48, 0.4, -0.1);
    part(0, 3, 0, 2.12, 0.02, 0.48, 0.08, 0.42, 0);
  } else if (kind == 32) {
    // Alice: blue dress, white apron, head and golden hair.
    part(0, 0, 0, 0.65, 0, 0.5, 0.65, 0.35, 0);
    part(0, 1, 0, 0.7, 0.31, 0.32, 0.45, 0.08, 0);
    part(0, 2, 0, 1.6, 0, 0.32, 0.38, 0.3, 0);
    part(0, 3, 0, 1.87, -0.06, 0.38, 0.25, 0.35, 0);
    part(0, 3, -0.3, 1.45, -0.1, 0.12, 0.55, 0.2, 0);
    part(0, 3, 0.3, 1.45, -0.1, 0.12, 0.55, 0.2, 0);
  } else if (kind == 33) {
    // Oversized teapot above the tea-party figures.
    part(0, 0, 0, 0, 0, 0.9, 0.7, 0.75, 0);
    part(0, 1, 0, 0.68, 0, 0.55, 0.10, 0.48, 0);
    part(0, 1, 0, 0.83, 0, 0.16, 0.16, 0.16, 0);
    part(0, 0, 1.02, 0.25, 0, 0.65, 0.18, 0.18, 0.5);
    part(0, 1, -1.02, 0.45, 0, 0.45, 0.08, 0.08, 0.6);
    part(0, 1, -1.02, -0.35, 0, 0.45, 0.08, 0.08, -0.6);
    part(0, 1, -1.35, 0.05, 0, 0.08, 0.45, 0.08, 0);
  } else if (kind == 34) {
    // Unit quarter-circle samples for smooth walkway turns.
    for (int i = 0; i <= 32; i++) {
      float t = i / 32.0;
      float a = t * 1.57079632679;
      float a2 = a * a;
      float c = 1.0 - a2 / 2.0 + a2 * a2 / 24.0 - a2 * a2 * a2 / 720.0 + a2 * a2 * a2 * a2 / 40320.0 - a2 * a2 * a2 * a2 * a2 / 3628800.0;
      float s = a * (1.0 - a2 / 6.0 + a2 * a2 / 120.0 - a2 * a2 * a2 / 5040.0 + a2 * a2 * a2 * a2 / 362880.0);
      if (i == 32) { c = 0; s = 1; }
      part(0, 0, t, c, s, 1, 1, 1, 0);
    }
  } else if (kind == 35 || kind == 39) {
    // Whorls of woody branches bearing individually modeled needles.
    float layer = kind == 39 ? 1.0 : 0.0;
    if (kind == 35) part(0, 0, 0, 3.3, 0, 0.16, 2.65, 0.16, 0);
    for (int level = 0; level < 7; level++) {
      float y = 1.35 + level * 0.6 + layer * 0.18;
      float length = 1.85 - level * 0.23;
      for (int b = 0; b < 8; b++) {
        float angle = (b - 4) * 0.76 + (level % 2) * 0.27 + (b % 3) * 0.04 + layer * 0.20;
        float dx = natureCos(angle), dz = natureSin(angle);
        for (int step = 1; step <= 3; step++) {
          float distance = length * step / 3.0 * (0.88 + (b % 4) * 0.05);
          float by = y + step * 0.08 + (b % 3) * 0.07;
          part(0, 0, dx * distance, by, dz * distance, 0.055, 0.16, 0.055, -dx * 0.9);
          for (int needle = 0; needle < 4; needle++) {
            float side = needle < 2 ? -1.0 : 1.0;
            float shift = (needle % 2 == 0 ? -0.07 : 0.07);
            part(0, 1 + (b + step + needle) % 3, dx * distance - dz * side * 0.13 + dx * shift,
              by + 0.08 + (needle % 2) * 0.08, dz * distance + dx * side * 0.13 + dz * shift,
              0.045, 0.31, 0.045, side * 0.65);
          }
        }
      }
    }
    for (int b = 0; b < 8; b++) {
      float angle = (b - 4) * 0.76 + layer * 0.20;
      for (int needle = 0; needle < 6; needle++)
        part(0, 1 + (b + needle) % 3, natureCos(angle) * (0.16 + (needle % 2) * 0.14),
          5.2 + needle * 0.11 + layer * 0.07, natureSin(angle) * (0.16 + (needle % 2) * 0.14),
          0.045, 0.30, 0.045, natureCos(angle) * 0.45);
    }
  } else if (kind == 36 || kind == 40) {
    // Branched shrub with separate leaves rather than a solid green mass.
    float layer = kind == 40 ? 1.0 : 0.0;
    for (int b = 0; b < 8; b++) {
      float angle = (b - 4) * 0.76 + (b % 3) * 0.07 + layer * 0.24;
      float dx = natureCos(angle), dz = natureSin(angle);
      for (int step = 1; step <= 4; step++) {
        float distance = step * (0.16 + (b % 3) * 0.025);
        float y = 0.12 + step * 0.17 + (b % 3) * 0.08 + layer * 0.05;
        part(0, 0, dx * distance, y, dz * distance, 0.035, 0.14, 0.035, -dx * 0.65);
        for (int leaf = 0; leaf < 8; leaf++) {
          float side = leaf < 4 ? -1.0 : 1.0;
          float spread = 0.08 + (leaf % 2) * 0.1;
          part(0, 1 + (b + step + leaf) % 3, dx * distance - dz * side * spread,
            y + (leaf % 4) * 0.09, dz * distance + dx * side * spread,
            0.14, 0.21, 0.075, side * 0.7);
        }
      }
    }
  } else if (kind == 37) {
    part(0, 0, 0, 0.28, 0, 0.025, 0.28, 0.025, 0);
    part(0, 0, -0.10, 0.23, 0, 0.06, 0.18, 0.025, -0.8);
    part(0, 0, 0.10, 0.35, 0.015, 0.06, 0.18, 0.025, 0.8);
    for (int petal = 0; petal < 8; petal++) {
      float angle = (petal - 4) * 0.78539816;
      float dx = natureCos(angle), dz = natureSin(angle);
      float ax = dx < 0 ? -dx : dx, az = dz < 0 ? -dz : dz;
      part(0, 1, dx * 0.13, 0.58, dz * 0.13, 0.055 + ax * 0.085, 0.035, 0.055 + az * 0.085, 0);
    }
    part(0, 2, 0, 0.61, 0, 0.075, 0.045, 0.075, 0);
  } else if (kind == 41) {
    // Positions are ground-level endpoints; scales on beams are inward and upward offsets.
    for (int side = -1; side <= 1; side += 2) {
      for (int depth = -1; depth <= 1; depth += 2) {
        part(0, 0, side * 1.5, 0.20, depth * 5.2, 1.5, 8.0, 3.774, 0);
        part(2, 1, side * 1.5, 0.10, depth * 5.2, 0.85, 0.20, 0.85, 0);
      }
      part(1, 2, 0, 0.20, side * 6.4, 0.01, 6.8, 5.156, 0);
      part(2, 1, 0, 0.10, side * 6.4, 0.85, 0.20, 0.85, 0);
    }
  } else if (kind == 42) {
    // Seat center, dinosaur scale and tangent-facing angle on the rotating deck.
    for (int i = 0; i < 16; i++) {
      float angle = i * 0.3926990817;
      float reduced = i <= 4 ? angle : (i <= 12 ? angle - 3.141592654 : angle - 6.283185307);
      float sign = i > 4 && i <= 12 ? -1.0 : 1.0;
      part(0, i % 3, 8.2 * sign * natureCos(reduced), 0.8744, 8.2 * sign * natureSin(reduced), 0.8, 0.42, 0.55, -angle);
    }
  } else if (kind == 43) {
    // Pole runs through the dinosaur's neck; arm terminates at the central hub.
    part(0, 0, 0, 2.675, 0.63, 0.075, 6.65, 0.075, 0);
    part(1, 0, -8.2, 6.0, 0, 0.075, 1, 1, 0);
    part(2, 0, 0, 0.22, 0, 0.7, 0.12, 0.65, 0);
  } else if (kind >= 44 && kind <= 46) {
    // Skin scutes follow the flanks of the body ellipsoid, with smaller natural variations.
    for (int side = -1; side <= 1; side += 2) {
      for (int col = -4; col <= 4; col++) {
        int edge = col < 0 ? -col : col;
        float taper = edge == 4 ? 0.58 : (edge == 3 ? 0.80 : (edge == 2 ? 0.92 : (edge == 1 ? 0.98 : 1.0)));
        for (int row = -2; row <= 2; row++) {
          float angle = row * 0.30 + ((col + side + 10) % 3 - 1) * 0.025;
          float offset = ((row + col + 12) % 3 - 1) * 0.035;
          int shade = (col + row + 12) % 5 == 0 ? 1 : 4;
          part(0, shade, side * 0.805 * taper * natureCos(angle),
            -0.22 + 0.64 * taper * natureSin(angle), col * 0.23 + offset,
            0.012, 0.026 + ((col + 4) % 3) * 0.004, 0.042 + ((row + 2) % 2) * 0.006, 0);
        }
      }
      // Claws, eyelids, pupils and nostrils provide distinct facial features.
      for (int leg = -1; leg <= 1; leg += 2)
        for (int toe = -1; toe <= 1; toe++)
          part(0, 2, side * 0.55 + toe * 0.13, -1.36, leg * 0.72 + 0.31, 0.055, 0.07, 0.11, 0);
      float eyeY = kind == 46 ? 1.83 : 0.04;
      float eyeZ = kind == 46 ? 1.84 : 1.48;
      part(0, 5, side * 0.31, eyeY, eyeZ, 0.065, 0.060, 0.065, 0);
      part(0, 3, side * 0.365, eyeY, eyeZ + 0.02, 0.018, 0.032, 0.032, 0);
      float noseY = kind == 46 ? 1.68 : -0.17;
      float noseZ = kind == 46 ? 2.30 : 1.90;
      part(0, 3, side * 0.20, noseY, noseZ, 0.035, 0.035, 0.025, 0);
    }
    if (kind == 44) {
      for (int side = -1; side <= 1; side += 2)
        for (int i = 0; i < 9; i++)
          part(1, 2, side * 0.10, 0.52, -1.0 + i * 0.24 + side * 0.06, 0.055, 0.40 - (i % 3) * 0.045, 0.16, 0);
    } else if (kind == 45) {
      for (int side = -1; side <= 1; side += 2)
        part(2, 2, side * 0.38, 0.14, 1.67, 0.10, 0.13, 0.47, 0);
    } else {
      for (int i = 0; i < 5; i++)
        part(1, 1, 0, 0.43, -0.75 + i * 0.34, 0.09, 0.15, 0.13, 0);
    }
  } else if (kind == 47) {
    // Bark fissures, individual fern leaflets, hanging vines and leaf midribs.
    for (int side = -1; side <= 1; side += 2) {
      for (int row = 0; row < 7; row++) {
        part(0, 4, side * 0.25, 0.45 + row * 0.50, 0.12, 0.035, 0.21, 0.035, side * 0.08);
        part(0, 2, side * 0.12, 0.42 + row * 0.50, -0.25, 0.028, 0.22, 0.028, side * -0.1);
      }
      for (int leaf = 0; leaf < 8; leaf++) {
        float height = 0.25 + leaf * 0.13;
        float spread = 0.18 + leaf * 0.07;
        part(0, 3, side * spread, height, 0.66, 0.11, 0.22 - leaf * 0.012, 0.045, side * -0.85);
        part(0, 1, side * spread, height + 0.04, -0.72, 0.10, 0.20 - leaf * 0.01, 0.045, side * -0.75);
      }
      part(0, 2, side * 0.95, 2.8, 0.14, 0.035, 1.1, 0.035, side * 0.17);
      for (int leaf = 0; leaf < 5; leaf++)
        part(0, 3, side * (0.96 + (leaf % 2) * 0.09), 2.05 + leaf * 0.35, 0.16, 0.10, 0.17, 0.035, side * 0.6);
    }
    for (int leaf = -2; leaf <= 2; leaf++)
      part(0, 3, leaf * 0.55, 4.1 - leaf * leaf * 0.08, 0.14, 0.035, 1.16, 0.035, -leaf * 0.38);
  } else if (kind == 48) {
    // Mossy boulders and fossil bones grouped around the central planting island.
    for (int side = -1; side <= 1; side += 2) {
      part(0, 0, side * 2.65, 0.50, -0.2, 0.65, 0.35, 0.50, side * 0.14);
      part(0, 1, side * 2.65, 0.75, -0.2, 0.52, 0.12, 0.42, side * 0.14);
      part(0, 2, side * 2.0, 0.48, 1.25, 0.52, 0.08, 0.09, side * 0.18);
      for (int rib = 0; rib < 4; rib++)
        part(0, 2, side * (1.72 + rib * 0.20), 0.53, 1.25, 0.045, 0.18, 0.055, side * -0.35);
    }
  } else if (kind == 49) {
    // Radial panels close the whole circumference; boarding steps climb over them.
    for (int i = 0; i < 24; i++) {
      float start = (i - 12) * 0.261799388;
      part(0, i % 2, start, 0.261799388, 0.9144, 1, 1, 1, 0);
    }
    // Six wooden treads descend outwards from the three-foot deck.
    for (int i = 0; i < 6; i++)
      part(1, 0, 0, 0.9144 - i * 0.1524, (i + 0.5) * 0.6, 3.0, 0.16, 0.6, 0);
  } else if (kind == 50) {
    // Cycle-synchronized lift, pitch, roll and yaw; the envelope rests at both ends.
    for (int i = 0; i <= 100; i++) {
      float u = i / 100.0;
      float speed = 16.0 * u * u * (1.0 - u) * (1.0 - u);
      float lift = speed * (1.9 + 0.2 * rideSin(25.132741229 * u));
      float pitch = 0.16 * speed * rideSin(25.132741229 * u);
      float roll = 0.14 * speed * rideSin(37.699111843 * u);
      float yaw = 0.12 * speed * rideSin(25.132741229 * u + 0.7);
      part(0, 0, u, lift, pitch, 1 + yaw, 1, 1, roll);
    }
  } else if (kind == 51) {
    // Prehistoric Parade safety fence around the 25 m perimeter with one front gate.
    // Groups: fence, left leaf (hinge-relative), right leaf (hinge-relative), gate frame.
    // Colors: dark green steel, gold, maroon, cream. Sizes are full box dimensions.
    for (int side = 0; side < 5; side++) {
      // Sides 0-2 are left, right and back; 3-4 flank the gate.
      int bays = side < 3 ? 10 : 4;
      float length = side < 3 ? 25.0 : 10.5;
      float bay = length / bays;
      float start = side == 4 ? 2.0 : -12.5;
      bool alongZ = side < 2;
      float fixedAt = side == 0 ? -12.5 : (side == 2 ? -12.5 : 12.5);
      for (int i = 0; i <= bays; i++) {
        float at = start + i * bay;
        float x = alongZ ? fixedAt : at;
        float z = alongZ ? at : fixedAt;
        part(0, 0, x, 0.65, z, 0.14, 1.3, 0.14, 0);
        part(0, 1, x, 1.34, z, 0.2, 0.08, 0.2, 0);
        if (i == bays) continue;
        float mid = at + bay / 2;
        float mx = alongZ ? fixedAt : mid;
        float mz = alongZ ? mid : fixedAt;
        part(0, 0, mx, 0.18, mz, alongZ ? 0.07 : bay, 0.07, alongZ ? bay : 0.07, 0);
        part(0, 1, mx, 1.15, mz, alongZ ? 0.09 : bay, 0.09, alongZ ? bay : 0.09, 0);
        int pickets = int(bay / 0.25);
        for (int p = 1; p < pickets; p++) {
          float offset = at + p * bay / pickets;
          part(0, 0, alongZ ? fixedAt : offset, 0.66, alongZ ? offset : fixedAt, 0.045, 1.0, 0.045, 0);
        }
      }
    }
    for (int leaf = 1; leaf <= 2; leaf++) {
      float dir = leaf == 1 ? 1.0 : -1.0;
      for (int p = 0; p <= 8; p++)
        part(leaf, 0, dir * (0.05 + p * 0.235), 0.72, 0, 0.05, 1.16, 0.05, 0);
      part(leaf, 0, dir * 0.99, 0.2, 0, 1.94, 0.09, 0.08, 0);
      part(leaf, 1, dir * 0.99, 1.28, 0, 1.94, 0.1, 0.09, 0);
      part(leaf, 1, dir * 0.99, 0.95, -0.07, 1.5, 0.07, 0.05, 0);
      part(leaf, 3, dir * 1.9, 0.95, 0.07, 0.12, 0.18, 0.08, 0);
    }
    for (int side = -1; side <= 1; side += 2) {
      part(3, 2, side * 2.1, 1.4, 12.5, 0.2, 2.8, 0.2, 0);
      part(3, 1, side * 2.1, 2.88, 12.5, 0.28, 0.16, 0.28, 0);
    }
    part(3, 2, 0, 2.65, 12.5, 4.0, 0.14, 0.14, 0);
    part(3, 3, 0, 2.35, 12.5, 2.8, 0.46, 0.08, 0);
    part(3, 1, 0, 2.6, 12.5, 2.9, 0.05, 0.1, 0);
    part(3, 1, 0, 2.1, 12.5, 2.9, 0.05, 0.1, 0);
  } else if (kind >= 100 && kind <= 116) {
    // Counter-rotation samples keep the hanging capsule level as the wheel turns.
    float angle = (kind - 100) * 0.3926990817;
    part(0, 0, 0, 0, 0, 1, 1, 1, -angle);
  } else if (kind == 9) {
    // Part groups: box, tent panel, cylinder, sphere, tie-down endpoints, category marker.
    // Part colors: maroon, gold, black, wood, dark wood, uniform, apron, skin, safety gold.
    part(5, 0, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(1, 0, 0, 0, 0, 5, 3.1, 5, 0);
    part(1, 1, 0, 0, 0, 5, 3.1, 5, 0.785398);
    part(1, 0, 0, 0, 0, 5, 3.1, 5, 1.570796);
    part(1, 1, 0, 0, 0, 5, 3.1, 5, 2.356194);
    part(1, 0, 0, 0, 0, 5, 3.1, 5, 3.141593);
    part(1, 1, 0, 0, 0, 5, 3.1, 5, 3.926991);
    part(1, 0, 0, 0, 0, 5, 3.1, 5, 4.712389);
    part(1, 1, 0, 0, 0, 5, 3.1, 5, 5.497787);
    part(2, 2, 3.536, 1.55, 3.536, 0.12, 3.1, 0.12, 0);
    part(2, 2, 0, 1.55, 5, 0.12, 3.1, 0.12, 0);
    part(2, 2, -3.536, 1.55, 3.536, 0.12, 3.1, 0.12, 0);
    part(2, 2, -3.536, 1.55, -3.536, 0.12, 3.1, 0.12, 0);
    part(2, 2, 0, 1.55, -5, 0.12, 3.1, 0.12, 0);
    part(2, 2, 3.536, 1.55, -3.536, 0.12, 3.1, 0.12, 0);
    part(0, 2, 4.619, 3.1, 1.913, 3.9, 0.18, 0.18, 2.356194);
    part(0, 2, 1.913, 3.1, 4.619, 3.9, 0.18, 0.18, 3.141593);
    part(0, 2, -1.913, 3.1, 4.619, 3.9, 0.18, 0.18, 3.926991);
    part(0, 2, -4.619, 3.1, 1.913, 3.9, 0.18, 0.18, 4.712389);
    part(0, 2, -4.619, 3.1, -1.913, 3.9, 0.18, 0.18, 5.497787);
    part(0, 2, -1.913, 3.1, -4.619, 3.9, 0.18, 0.18, 6.283185);
    part(0, 2, 1.913, 3.1, -4.619, 3.9, 0.18, 0.18, 7.068583);
    part(0, 2, 4.619, 3.1, -1.913, 3.9, 0.18, 0.18, 7.853982);

    part(5, 5, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(0, 2, 3.926, 2.9, 1.626, 3.55, 0.035, 0.035, 2.356194);
    part(0, 2, 1.626, 2.9, 3.926, 3.55, 0.035, 0.035, 3.141593);
    part(0, 2, -1.626, 2.9, 3.926, 3.55, 0.035, 0.035, 3.926991);
    part(0, 2, -3.926, 2.9, 1.626, 3.55, 0.035, 0.035, 4.712389);
    part(0, 2, -3.926, 2.9, -1.626, 3.55, 0.035, 0.035, 5.497787);
    part(0, 2, -1.626, 2.9, -3.926, 3.55, 0.035, 0.035, 6.283185);
    part(0, 2, 1.626, 2.9, -3.926, 3.55, 0.035, 0.035, 7.068583);
    part(0, 2, 3.926, 2.9, -1.626, 3.55, 0.035, 0.035, 7.853982);
    part(3, 1, 4.6, 2.9, 0, 0.12, 0.12, 0.12, 0);
    part(3, 1, 3.25, 2.9, 3.25, 0.12, 0.12, 0.12, 0);
    part(3, 1, 0, 2.9, 4.6, 0.12, 0.12, 0.12, 0);
    part(3, 1, -3.25, 2.9, 3.25, 0.12, 0.12, 0.12, 0);
    part(3, 1, -4.6, 2.9, 0, 0.12, 0.12, 0.12, 0);
    part(3, 1, -3.25, 2.9, -3.25, 0.12, 0.12, 0.12, 0);
    part(3, 1, 0, 2.9, -4.6, 0.12, 0.12, 0.12, 0);
    part(3, 1, 3.25, 2.9, -3.25, 0.12, 0.12, 0.12, 0);
    part(0, 0, 4.75, 2.52, 0, 0.12, 0.38, 0.5, 0);
    part(0, 1, 0, 2.52, 4.75, 0.5, 0.38, 0.12, 1.570796);
    part(0, 0, -4.75, 2.52, 0, 0.12, 0.38, 0.5, 0);
    part(0, 1, 0, 2.52, -4.75, 0.5, 0.38, 0.12, 1.570796);

    part(5, 1, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(0, 3, 2.8, 0.43, 2.3, 0.82, 0.86, 3.3, 0);
    part(0, 3, 2.8, 0.93, 2.3, 1.02, 0.14, 3.55, 0);
    part(0, 4, 2.4, 1.35, 2.3, 0.12, 0.72, 3.4, 0);
    part(0, 4, 2.8, 2.05, 2.3, 0.12, 0.72, 3.45, 0);
    part(0, 4, 3.24, 0.45, 0.68, 0.9, 0.9, 0.12, 0);
    part(0, 4, 3.24, 0.45, 3.92, 0.9, 0.9, 0.12, 0);
    part(0, 4, 2.75, 1.14, 1.55, 0.55, 0.24, 0.48, 0);

    part(5, 2, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(0, 5, 1.58, 0.95, 2.3, 0.42, 0.78, 0.42, 0);
    part(0, 6, 1.8, 0.83, 2.54, 0.12, 0.5, 0.3, 0);
    part(3, 7, 1.58, 1.52, 2.3, 0.22, 0.22, 0.22, 0);
    part(2, 2, 1.46, 0.31, 2.3, 0.08, 0.62, 0.08, 0);
    part(2, 2, 1.7, 0.31, 2.3, 0.08, 0.62, 0.08, 0);
    part(0, 5, 1.58, 1.1, 2.03, 0.15, 0.15, 0.55, -0.2);
    part(0, 5, 1.58, 1.1, 2.57, 0.15, 0.15, 0.55, 0.2);

    part(5, 3, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(0, 3, -1.35, 0.78, -1.85, 1.35, 0.16, 2.4, 0);
    part(2, 4, -1.75, 0.38, -2.5, 0.07, 0.68, 0.07, 0);
    part(2, 4, -0.95, 0.38, -2.5, 0.07, 0.68, 0.07, 0);
    part(2, 4, -1.75, 0.38, -1.2, 0.07, 0.68, 0.07, 0);
    part(2, 4, -0.95, 0.38, -1.2, 0.07, 0.68, 0.07, 0);
    part(0, 3, -2.34, 0.44, -1.85, 0.38, 0.12, 2.25, 0);
    part(0, 3, -0.36, 0.44, -1.85, 0.38, 0.12, 2.25, 0);

    part(5, 3, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(0, 3, -1.35, 0.78, 1.85, 1.35, 0.16, 2.4, 0);
    part(2, 4, -1.75, 0.38, 1.2, 0.07, 0.68, 0.07, 0);
    part(2, 4, -0.95, 0.38, 1.2, 0.07, 0.68, 0.07, 0);
    part(2, 4, -1.75, 0.38, 2.5, 0.07, 0.68, 0.07, 0);
    part(2, 4, -0.95, 0.38, 2.5, 0.07, 0.68, 0.07, 0);
    part(0, 3, -2.34, 0.44, 1.85, 0.38, 0.12, 2.25, 0);
    part(0, 3, -0.36, 0.44, 1.85, 0.38, 0.12, 2.25, 0);

    part(5, 4, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(4, 2, 3.536, 3, 3.536, 0.025, 0.025, 0.025, 0);
    part(4, 2, 4.55, 0.12, 4.55, 0.025, 0.025, 0.025, 0);
    part(2, 2, 3.93, 0.36, 3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, 5.17, 0.36, 3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, 3.93, 0.36, 5.17, 0.06, 0.72, 0.06, 0);
    part(2, 2, 5.17, 0.36, 5.17, 0.06, 0.72, 0.06, 0);
    part(0, 1, 4.55, 0.46, 3.93, 1.24, 0.11, 0.08, 0);
    part(0, 2, 4.55, 0.46, 5.17, 1.24, 0.11, 0.08, 0);
    part(0, 2, 3.93, 0.46, 4.55, 0.08, 0.11, 1.24, 0);
    part(0, 1, 5.17, 0.46, 4.55, 0.08, 0.11, 1.24, 0);
    part(2, 8, 4.55, 0.12, 4.55, 0.14, 0.24, 0.14, 0);

    part(5, 4, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(4, 2, -3.536, 3, 3.536, 0.025, 0.025, 0.025, 0);
    part(4, 2, -4.55, 0.12, 4.55, 0.025, 0.025, 0.025, 0);
    part(2, 2, -3.93, 0.36, 3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, -5.17, 0.36, 3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, -3.93, 0.36, 5.17, 0.06, 0.72, 0.06, 0);
    part(2, 2, -5.17, 0.36, 5.17, 0.06, 0.72, 0.06, 0);
    part(0, 1, -4.55, 0.46, 3.93, 1.24, 0.11, 0.08, 0);
    part(0, 2, -4.55, 0.46, 5.17, 1.24, 0.11, 0.08, 0);
    part(0, 2, -3.93, 0.46, 4.55, 0.08, 0.11, 1.24, 0);
    part(0, 1, -5.17, 0.46, 4.55, 0.08, 0.11, 1.24, 0);
    part(2, 8, -4.55, 0.12, 4.55, 0.14, 0.24, 0.14, 0);

    part(5, 4, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(4, 2, -3.536, 3, -3.536, 0.025, 0.025, 0.025, 0);
    part(4, 2, -4.55, 0.12, -4.55, 0.025, 0.025, 0.025, 0);
    part(2, 2, -3.93, 0.36, -3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, -5.17, 0.36, -3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, -3.93, 0.36, -5.17, 0.06, 0.72, 0.06, 0);
    part(2, 2, -5.17, 0.36, -5.17, 0.06, 0.72, 0.06, 0);
    part(0, 1, -4.55, 0.46, -3.93, 1.24, 0.11, 0.08, 0);
    part(0, 2, -4.55, 0.46, -5.17, 1.24, 0.11, 0.08, 0);
    part(0, 2, -3.93, 0.46, -4.55, 0.08, 0.11, 1.24, 0);
    part(0, 1, -5.17, 0.46, -4.55, 0.08, 0.11, 1.24, 0);
    part(2, 8, -4.55, 0.12, -4.55, 0.14, 0.24, 0.14, 0);

    part(5, 4, 0, 0, 0, 0.01, 0.01, 0.01, 0);
    part(4, 2, 3.536, 3, -3.536, 0.025, 0.025, 0.025, 0);
    part(4, 2, 4.55, 0.12, -4.55, 0.025, 0.025, 0.025, 0);
    part(2, 2, 3.93, 0.36, -3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, 5.17, 0.36, -3.93, 0.06, 0.72, 0.06, 0);
    part(2, 2, 3.93, 0.36, -5.17, 0.06, 0.72, 0.06, 0);
    part(2, 2, 5.17, 0.36, -5.17, 0.06, 0.72, 0.06, 0);
    part(0, 1, 4.55, 0.46, -3.93, 1.24, 0.11, 0.08, 0);
    part(0, 2, 4.55, 0.46, -5.17, 1.24, 0.11, 0.08, 0);
    part(0, 2, 3.93, 0.46, -4.55, 0.08, 0.11, 1.24, 0);
    part(0, 1, 5.17, 0.46, -4.55, 0.08, 0.11, 1.24, 0);
    part(2, 8, 4.55, 0.12, -4.55, 0.14, 0.24, 0.14, 0);
  }
}
