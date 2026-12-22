"""What each ability is, in the few types a defender tells apart."""

from __future__ import annotations

TYPES = ("smoke", "star", "flash", "scan", "stun", "damage", "wall", "trap", "move", "boost", "decoy")

_BY_TYPE = {
    "smoke": "nebula-dissipate sky-smoke ruse cyber-cage cove cloudburst dark-cover poison-cloud viper's-pit waveform",
    "star": "stars",
    "flash": "flashpoint dizzy flash-drive paranoia curveball leer guiding-light arc-rose blindside",
    "scan": "spycam neural-theft prowler haunt nightfall zero-point trailblazer seekers recon-bolt owl-drone stealth-drone boom-bot wingman",
    "stun": "nova-pulse gravity-well fault-line rolling-thunder meddle gravnet annihilation seize thrash storm-surge reckoning undercut null-cmd "
            "lockdown relay-bolt slow-orb special-delivery razorvine steel-garden saturate convergent-paths m-pulse bassquake",
    "damage": "aftershock incendiary orbital-strike mosh-pit frag-ment nanoswarm hot-hands paint-shells showstopper shock-bolt hunter's-fury "
              "guided-salvo armageddon snake-bite",
    "wall": "barrier-mesh high-tide cascade contingency fast-lane blaze barrier-orb toxic-screen",
    "trap": "trademark trapwire sonic-sensor turret alarmbot shear chokehold interceptor",
    "move": "rendezvous tailwind updraft high-gear shrouded-step from-the-shadows blast-pack gatecrash dimensional-drift refract light-speed crosscut",
    "boost": "headhunter tour-de-force stim-beacon pick-me-up not-dead-yet double-tap kill-contract devour healing-orb resurrection regrowth "
             "harmonize",
    "decoy": "fakeout",
}  # fmt: skip
TYPE_OF = {ability: kind for kind, names in _BY_TYPE.items() for ability in names.split()}


def ability_type(ability: str) -> str:
    return TYPE_OF.get(ability, "boost")
