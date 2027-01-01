// Only the server interprets these rules; a script result never authenticates a session.
void build(int kind) {
  if (kind == 0) part(0, 0, 1, 5, 0, 1, 1, 1, 0);
  else if (kind == 1) part(0, 0, 1, 400, 20, 1, 1, 1, 0);
  else if (kind == 2) part(0, 0, 1, 200, 10, 1, 1, 1, 0);
  else if (kind == 3) part(0, 0, 1, 20, 0, 1, 1, 1, 0);
  // Vendor token prices: lemonade, snack, treat, poster, souvenir shirt.
  else if (kind == 4) part(0, 0, 1, 1, 0, 1, 1, 1, 0);
  else if (kind == 5) part(0, 0, 1, 2, 0, 1, 1, 1, 0);
  else if (kind == 6) part(0, 0, 1, 2, 0, 1, 1, 1, 0);
  else if (kind == 7) part(0, 0, 1, 2, 0, 1, 1, 1, 0);
  else if (kind == 8) part(0, 0, 1, 5, 0, 1, 1, 1, 0);
}
