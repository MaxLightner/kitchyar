import type { DiningSeats } from './types';

export const DINING_SEATS: readonly DiningSeats[] = [2, 4, 6, 8];

export function nextDiningSeats(current:DiningSeats,direction:number):DiningSeats {
  const index=DINING_SEATS.indexOf(current);
  return DINING_SEATS[(index+(direction>0?1:DINING_SEATS.length-1))%DINING_SEATS.length];
}

export function diningLayout(seats: DiningSeats, shape: 'round' | 'rect' = 'rect') {
  const round = seats === 2 || (seats === 4 && shape === 'round');
  if (seats === 4 && round) {
    const radius = 56, seatOffset = 87;
    return { width: radius * 2, depth: radius * 2, round: true, chairs: [
      {x:0,z:-seatOffset,yaw:0},{x:0,z:seatOffset,yaw:Math.PI},
      {x:-seatOffset,z:0,yaw:Math.PI/2},{x:seatOffset,z:0,yaw:-Math.PI/2},
    ] };
  }
  const [width, depth] = { 2: [86, 86], 4: [144, 88], 6: [184, 94], 8: [232, 102] }[seats];
  const across = seats === 2 ? 1 : seats === 8 ? 3 : 2;
  const chairs = [-1, 1].flatMap(side => Array.from({ length: across }, (_, index) => ({
    x: (index - (across - 1) / 2) * 56,
    z: side * (depth / 2 + 22),
    yaw: side === 1 ? Math.PI : 0,
  })));
  if (seats >= 6) {
    chairs.push({ x: -width / 2 - 22, z: 0, yaw: Math.PI / 2 });
    chairs.push({ x: width / 2 + 22, z: 0, yaw: -Math.PI / 2 });
  }
  return { width, depth, round, chairs };
}

export function snapDiningPosition(xCm: number, yCm: number) {
  return { xCm: Math.round(xCm / 5) * 5, yCm: Math.round(yCm / 5) * 5 };
}

/** Conservative plan envelope covers the table AND all chairs, in cm.
 * This is shared by the smart wizard and island collision check. */
export function diningFootprint(item:import('./types').FloorFurniture){
 const layout=item.kind==='tv'?null:diningLayout(item.seats,item.shape);
 const w=layout?Math.max(layout.width/2,...layout.chairs.map(c=>Math.abs(c.x)+28)):90;
 const d=layout?Math.max(layout.depth/2,...layout.chairs.map(c=>Math.abs(c.z)+28)):21;
 const a=item.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y])=>({x:item.xCm+c*x-s*y,y:item.yCm+s*x+c*y}));
}
