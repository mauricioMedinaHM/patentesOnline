export function isRosario(name: string) {
  return name.trim().toLowerCase() === "rosario";
}

export function PlayerName({ name }: { name?: string }) {
  return name && isRosario(name) ? <span className="rosario">{name}</span> : name;
}
