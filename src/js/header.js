import { record, value } from "./schema.js";

export const saveHeaderSchema = record([
  { name: "magic_number", type: value("int32") },
  { name: "game_version", type: value("int32") },
  { name: "module_version", type: value("int32") },
  { name: "savegame_name", type: value("string") },
  { name: "player_name", type: value("string") },
  { name: "player_level", type: value("int32") },
  { name: "date", type: value("float32") },
]);
