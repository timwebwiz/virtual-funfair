// Inventory rules: classifies, filters and sorts the player's items.
// The loader prepends COUNT, FILTER_CATEGORY, FILTER_RARITY, FILTER_USAGE (-1 is any), SORT,
// itemType(i) and nameRank(i). Each match is returned as
// part(index, category, position, rarity, usage, 0, 0, 0, 0).
//
// Item types: 0 tokens, 1 tickets, 2 full-day pass, 3 area-day pass, 4 active pass, 5 poster,
// 6 shirt, 7 explorer trophy, 8 explorer reward, 9 creative reward, 10 welcome gift.
// Categories: 0 currency, 1 passes, 2 souvenirs, 3 trophies, 4 rewards.
// Rarity: 0 common, 1 uncommon, 2 rare, 3 epic.
// Usage: 0 spend, 1 wear, 2 park entry, 3 collection.
// Sort: 0 type, 1 rarity (rarest first), 2 usage, 3 name.

int category(int type) {
  if (type <= 1) return 0;
  if (type <= 4) return 1;
  if (type <= 6) return 2;
  if (type == 7) return 3;
  return 4;
}

int rarity(int type) {
  if (type == 7) return 3;
  if (type == 2 || type == 6) return 2;
  if (type == 3 || type == 4 || type == 5 || type == 8 || type == 9) return 1;
  return 0;
}

int usage(int type) {
  if (type <= 1) return 0;
  if (type <= 4) return 2;
  if (type == 6) return 1;
  return 3;
}

bool matches(int i) {
  int type = itemType(i);
  return (FILTER_CATEGORY < 0 || category(type) == FILTER_CATEGORY) &&
    (FILTER_RARITY < 0 || rarity(type) == FILTER_RARITY) &&
    (FILTER_USAGE < 0 || usage(type) == FILTER_USAGE);
}

int sortKey(int i) {
  int type = itemType(i);
  if (SORT == 1) return 3 - rarity(type);
  if (SORT == 2) return usage(type);
  if (SORT == 3) return 0;
  return category(type);
}

bool precedes(int a, int b) {
  int first = sortKey(a), second = sortKey(b);
  if (first != second) return first < second;
  if (nameRank(a) != nameRank(b)) return nameRank(a) < nameRank(b);
  return a < b;
}

void build(int kind) {
  for (int i = 0; i < COUNT; ++i) {
    if (!matches(i)) continue;
    int position = 0;
    for (int j = 0; j < COUNT; ++j) {
      if (j != i && matches(j) && precedes(j, i)) ++position;
    }
    int type = itemType(i);
    part(i, category(type), position, rarity(type), usage(type), 0, 0, 0, 0);
  }
}
