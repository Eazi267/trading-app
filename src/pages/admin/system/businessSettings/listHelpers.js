// Small helpers for the list editors in Business Settings (Help centre questions, Support topics).

// Returns a copy of the list with the item at index i moved one place up (dir -1) or down (dir +1).
export function moveItem(list, i, dir) {
  const j = i + dir
  if (j < 0 || j >= list.length) return list
  const copy = [...list]
  ;[copy[i], copy[j]] = [copy[j], copy[i]]
  return copy
}

// A readable, unique id for a new item. The server cleans every id again, so this only has to be unique here.
let counter = 0
export function makeId(prefix) {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}`
}

// Plain deep copy of JSON-shaped data, so editing a draft never touches the live settings object.
export function clone(value) {
  return JSON.parse(JSON.stringify(value))
}
