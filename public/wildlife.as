// Groups: 0 body, 1 left wing, 2 right wing. Colors are supplied by the host.
void build(int kind) {
  part(0, 0, 0, 0.34, 0, 0.25, 0.25, 0.39, 0);
  part(0, 1, 0, 0.22, 0.12, 0.19, 0.13, 0.27, 0);
  part(0, 0, 0, 0.49, 0.36, 0.20, 0.19, 0.20, 0);
  part(0, 1, 0, 0.40, 0.51, 0.14, 0.09, 0.10, 0);
  for (int side = -1; side <= 1; side += 2) {
    part(0, 2, side * 0.16, 0.52, 0.46, 0.035, 0.035, 0.028, 0);
    part(0, 4, side * 0.17, 0.53, 0.48, 0.012, 0.012, 0.010, 0);
    if (kind != 2) {
      float earHeight = kind == 0 ? 0.23 : 0.10;
      float earY = kind == 0 ? 0.79 : 0.67;
      part(0, 0, side * 0.10, earY, 0.32, 0.07, earHeight, 0.06, -side * 0.15);
      part(0, 3, side * 0.10, earY, 0.375, 0.037, earHeight * 0.72, 0.015, -side * 0.15);
      part(0, 0, side * 0.16, 0.12, -0.12, 0.09, 0.12, 0.17, 0);
      part(0, 0, side * 0.15, 0.12, 0.27, 0.06, 0.12, 0.08, 0);
      part(0, 1, side * 0.15, 0.065, 0.36, 0.07, 0.045, 0.12, 0);
      for (int w = 0; w < 3; w++) {
        part(0, 4, side * 0.15, 0.38 + w * 0.025, 0.55, 0.14, 0.006, 0.006, side * (w - 1) * 0.12);
      }
    }
  }
  if (kind == 2) {
    part(0, 5, 0, 0.43, 0.59, 0.075, 0.06, 0.12, 0);
    for (int side = -1; side <= 1; side += 2) {
      int wing = side < 0 ? 1 : 2;
      part(wing, 0, side * 0.20, 0, -0.04, 0.27, 0.06, 0.29, 0);
      for (int feather = 0; feather < 3; feather++) {
        part(wing, 1, side * (0.25 + feather * 0.055), -0.015, -0.14 - feather * 0.04, 0.09, 0.025, 0.16, side * 0.15);
      }
    }
    part(0, 0, 0, 0.34, -0.42, 0.14, 0.04, 0.25, 0);
  } else {
    part(0, 3, 0, 0.43, 0.60, 0.045, 0.035, 0.025, 0);
    if (kind == 1) {
      part(0, 0, 0, 0.56, -0.45, 0.20, 0.43, 0.20, 0);
      part(0, 1, 0, 0.69, -0.48, 0.12, 0.27, 0.11, 0);
    } else {
      part(0, 1, 0, 0.34, -0.41, 0.10, 0.10, 0.10, 0);
    }
    // Short, layered tufts follow the animal's flanks and back.
    for (int side = -1; side <= 1; side += 2) {
      for (int row = 0; row < 4; row++) {
        for (int along = 0; along < 7; along++) {
          float y = 0.31 + row * 0.065;
          float x = side * (0.25 - row * 0.016);
          float z = -0.28 + along * 0.09;
          part(0, (row + along) % 5 == 0 ? 1 : 0, x, y, z, 0.018, 0.065, 0.014, -side * 0.45);
        }
      }
      if (kind == 1) {
        for (int row = 0; row < 5; row++)
          for (int along = 0; along < 4; along++)
            part(0, (row + along) % 3 == 0 ? 1 : 0, side * (0.16 - along * 0.02),
              0.43 + row * 0.12, -0.49 - along * 0.025, 0.018, 0.10, 0.015, -side * 0.4);
      }
    }
  }
}
