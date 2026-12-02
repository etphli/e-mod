// Drain events every step so a muted or very busy scene cannot build a backlog.
export function readImpacts(world, events, enabled, hit) {
  let count = 0;
  events.drainCollisionEvents((a, b, started) => {
    if (!enabled || !started || count >= 8) return;
    const c1 = world.getCollider(a),
      c2 = world.getCollider(b);
    if (!c1 || !c2) return;
    const one = c1.parent(),
      two = c2.parent();
    const body =
      one.isDynamic() && (!two.isDynamic() || one.linvel().y < two.linvel().y)
        ? one
        : two;
    if (!body.userData) return;
    let impulse = 0;
    world.contactPair(c1, c2, (manifold) => {
      for (let i = 0; i < manifold.numContacts(); i++)
        impulse += manifold.contactImpulse(i);
    });
    impulse /= Math.max(0.002, Math.min(1, body.userData.kg));
    if (impulse < 0.14) return;
    count++;
    hit(body.userData.type, impulse, body.translation());
  });
}
