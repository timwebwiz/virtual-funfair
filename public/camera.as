// Camera settings. Each row stores three values in x, y, z, a step in sx and its row number
// in rotation. Rows 0-3 are minimum, default, maximum.
void setting(int row, float a, float b, float c, float step) {
  part(0, 0, a, b, c, step, 1.0, 1.0, row);
}

void build(int kind) {
  if (kind == 0) {
    setting(0, 45.0, 60.0, 100.0, 1.0);   // field of view, degrees
    setting(1, 0.25, 1.0, 3.0, 0.05);     // look sensitivity, multiplier
    setting(2, 4.0, 8.0, 16.0, 0.5);      // third-person distance, metres
    setting(3, -1.2, 0.0, 1.2, 0.05);     // vertical look, radians
    setting(4, 0.72, 0.92, 0.25, 1.0);    // eye height ratio: seated, standing, lying
    setting(5, 8.0, 12.0, 8.0, 1.0);      // names: near metres, interaction metres, reveal seconds
    setting(6, 6.0, 4.0, 2.5, 1.0);       // drag yaw and pitch (mrad per pixel), gamepad rad/s
  }
}
