"""Controlled LoL Pro Coaching Taxonomy: champion archetypes, flex roles, and playstyle traits."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ChampionProfile:
    name: str
    roles: tuple[str, ...]
    archetypes: tuple[str, ...]


@dataclass(frozen=True)
class TraitDefinition:
    key: str
    label: str
    category: str
    description: str
    default_counterplay: str
    exploited_by_archetypes: tuple[str, ...]


ROLES = ("TOP", "JUNGLE", "MID", "BOT", "SUPPORT")

ARCHETYPE_LABELS: dict[str, str] = {
    "low_econ_engage": "Low-Econ Engage",
    "carry_skirmisher": "Carry Skirmisher",
    "weak_side_anchor": "Weak-Side Anchor",
    "control_scaling_mage": "Control / Scaling Mage",
    "playmaking_roamer": "Playmaking Roamer",
    "hypercarry_adc": "Hypercarry ADC",
    "utility_poke_adc": "Utility / Lane-Prio ADC",
    "enchanter_peel": "Enchanter / Peel",
    "dive_pick": "Dive & Pick",
    "front_to_back": "Front-to-Back",
    "poke_siege": "Poke & Siege",
    "split_side_pressure": "Split / Side-Lane Pressure",
}

# Comprehensive pro-play champion archetype & flex-role map (2025-2026 pro meta)
_RAW_CHAMPIONS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    # Top / Flex
    "Aatrox": (("TOP",), ("carry_skirmisher", "front_to_back")),
    "Ambessa": (("TOP", "JUNGLE"), ("carry_skirmisher", "dive_pick", "split_side_pressure")),
    "Aurora": (("TOP", "MID"), ("playmaking_roamer", "split_side_pressure", "dive_pick")),
    "Camille": (("TOP", "SUPPORT"), ("carry_skirmisher", "dive_pick", "split_side_pressure")),
    "Cho'Gath": (("TOP", "MID"), ("weak_side_anchor", "front_to_back")),
    "Darius": (("TOP",), ("carry_skirmisher", "split_side_pressure")),
    "Fiora": (("TOP",), ("carry_skirmisher", "split_side_pressure")),
    "Gangplank": (("TOP",), ("split_side_pressure", "poke_siege")),
    "Gnar": (("TOP",), ("weak_side_anchor", "split_side_pressure", "front_to_back")),
    "Gragas": (("TOP", "JUNGLE", "MID"), ("weak_side_anchor", "low_econ_engage", "front_to_back")),
    "Gwen": (("TOP", "JUNGLE"), ("carry_skirmisher", "split_side_pressure")),
    "Irelia": (("TOP", "MID"), ("carry_skirmisher", "dive_pick", "split_side_pressure")),
    "Jax": (("TOP", "JUNGLE"), ("carry_skirmisher", "split_side_pressure", "dive_pick")),
    "Jayce": (("TOP", "MID"), ("poke_siege", "split_side_pressure", "carry_skirmisher")),
    "K'Sante": (("TOP",), ("weak_side_anchor", "low_econ_engage", "front_to_back")),
    "Kennen": (("TOP",), ("dive_pick", "front_to_back")),
    "Malphite": (("TOP",), ("weak_side_anchor", "low_econ_engage", "dive_pick")),
    "Mordekaiser": (("TOP",), ("weak_side_anchor", "front_to_back")),
    "Olaf": (("TOP", "JUNGLE"), ("carry_skirmisher", "dive_pick")),
    "Ornn": (("TOP",), ("weak_side_anchor", "low_econ_engage", "front_to_back")),
    "Poppy": (("TOP", "JUNGLE", "SUPPORT"), ("weak_side_anchor", "low_econ_engage", "front_to_back")),
    "Renekton": (("TOP", "MID"), ("weak_side_anchor", "carry_skirmisher", "dive_pick")),
    "Rumble": (("TOP", "MID", "JUNGLE"), ("weak_side_anchor", "front_to_back", "dive_pick")),
    "Shen": (("TOP", "SUPPORT"), ("weak_side_anchor", "low_econ_engage")),
    "Sion": (("TOP",), ("weak_side_anchor", "low_econ_engage", "front_to_back")),
    "Twisted Fate": (("TOP", "MID"), ("playmaking_roamer", "split_side_pressure")),
    "Udyr": (("TOP", "JUNGLE"), ("weak_side_anchor", "front_to_back")),
    "Urgot": (("TOP",), ("weak_side_anchor", "front_to_back")),
    "Vladimir": (("TOP", "MID"), ("control_scaling_mage", "split_side_pressure")),
    "Volibear": (("TOP", "JUNGLE"), ("carry_skirmisher", "dive_pick")),
    "Yorick": (("TOP",), ("split_side_pressure",)),
    "Zac": (("TOP", "JUNGLE", "SUPPORT"), ("low_econ_engage", "dive_pick", "front_to_back")),
    # Jungle
    "Amumu": (("JUNGLE", "SUPPORT"), ("low_econ_engage", "dive_pick")),
    "Bel'Veth": (("JUNGLE",), ("carry_skirmisher",)),
    "Brand": (("JUNGLE", "MID", "SUPPORT"), ("carry_skirmisher", "front_to_back")),
    "Diana": (("JUNGLE", "MID"), ("carry_skirmisher", "dive_pick")),
    "Dr. Mundo": (("TOP", "JUNGLE"), ("weak_side_anchor", "front_to_back")),
    "Ekko": (("JUNGLE", "MID"), ("carry_skirmisher", "dive_pick")),
    "Elise": (("JUNGLE", "SUPPORT"), ("carry_skirmisher", "dive_pick")),
    "Graves": (("JUNGLE",), ("carry_skirmisher",)),
    "Hecarim": (("JUNGLE",), ("carry_skirmisher", "dive_pick")),
    "Ivern": (("JUNGLE",), ("enchanter_peel", "low_econ_engage")),
    "Jarvan IV": (("JUNGLE",), ("low_econ_engage", "dive_pick")),
    "Karthus": (("JUNGLE",), ("carry_skirmisher", "control_scaling_mage")),
    "Kayn": (("JUNGLE",), ("carry_skirmisher", "dive_pick")),
    "Kha'Zix": (("JUNGLE",), ("carry_skirmisher", "dive_pick")),
    "Kindred": (("JUNGLE",), ("carry_skirmisher", "front_to_back")),
    "Lee Sin": (("JUNGLE",), ("carry_skirmisher", "dive_pick")),
    "Lillia": (("JUNGLE",), ("carry_skirmisher", "front_to_back")),
    "Maokai": (("JUNGLE", "SUPPORT", "TOP"), ("low_econ_engage", "front_to_back")),
    "Naafiri": (("JUNGLE", "MID"), ("carry_skirmisher", "dive_pick")),
    "Nidalee": (("JUNGLE",), ("carry_skirmisher", "poke_siege")),
    "Nocturne": (("JUNGLE",), ("low_econ_engage", "dive_pick")),
    "Nunu & Willump": (("JUNGLE",), ("low_econ_engage",)),
    "Pantheon": (("JUNGLE", "SUPPORT", "TOP", "MID"), ("low_econ_engage", "dive_pick", "playmaking_roamer")),
    "Rek'Sai": (("JUNGLE", "TOP"), ("low_econ_engage", "dive_pick")),
    "Sejuani": (("JUNGLE", "TOP"), ("low_econ_engage", "front_to_back")),
    "Skarner": (("JUNGLE", "TOP"), ("low_econ_engage", "front_to_back", "dive_pick")),
    "Taliyah": (("JUNGLE", "MID"), ("control_scaling_mage", "playmaking_roamer", "front_to_back")),
    "Trundle": (("JUNGLE", "TOP"), ("low_econ_engage", "split_side_pressure")),
    "Vi": (("JUNGLE",), ("low_econ_engage", "dive_pick")),
    "Viego": (("JUNGLE",), ("carry_skirmisher", "dive_pick")),
    "Wukong": (("JUNGLE", "TOP"), ("low_econ_engage", "carry_skirmisher", "dive_pick")),
    "Xin Zhao": (("JUNGLE",), ("low_econ_engage", "carry_skirmisher", "dive_pick")),
    "Zed": (("JUNGLE", "MID"), ("carry_skirmisher", "dive_pick")),
    "Zyra": (("JUNGLE", "SUPPORT"), ("carry_skirmisher", "poke_siege")),
    # Mid
    "Ahri": (("MID",), ("playmaking_roamer", "dive_pick")),
    "Akali": (("MID", "TOP"), ("playmaking_roamer", "carry_skirmisher", "dive_pick")),
    "Akshan": (("MID", "TOP"), ("playmaking_roamer", "split_side_pressure")),
    "Anivia": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Annie": (("MID", "SUPPORT"), ("playmaking_roamer", "dive_pick")),
    "Aurelion Sol": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Azir": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Cassiopeia": (("MID", "TOP"), ("control_scaling_mage", "front_to_back")),
    "Corki": (("MID", "BOT"), ("control_scaling_mage", "poke_siege", "utility_poke_adc")),
    "Galio": (("MID", "SUPPORT"), ("playmaking_roamer", "low_econ_engage", "dive_pick")),
    "Hwei": (("MID", "BOT", "SUPPORT"), ("control_scaling_mage", "poke_siege", "front_to_back")),
    "Kassadin": (("MID",), ("control_scaling_mage", "split_side_pressure")),
    "Karma": (("MID", "SUPPORT", "TOP"), ("enchanter_peel", "poke_siege")),
    "LeBlanc": (("MID", "SUPPORT"), ("playmaking_roamer", "dive_pick")),
    "Lissandra": (("MID",), ("playmaking_roamer", "low_econ_engage", "dive_pick")),
    "Lux": (("MID", "SUPPORT"), ("poke_siege", "control_scaling_mage")),
    "Malzahar": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Mel": (("MID", "BOT", "SUPPORT"), ("control_scaling_mage", "poke_siege")),
    "Neeko": (("MID", "SUPPORT"), ("playmaking_roamer", "dive_pick")),
    "Orianna": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Qiyana": (("MID", "JUNGLE"), ("playmaking_roamer", "dive_pick")),
    "Ryze": (("MID", "TOP"), ("control_scaling_mage", "split_side_pressure", "playmaking_roamer")),
    "Sylas": (("MID", "TOP", "JUNGLE"), ("playmaking_roamer", "carry_skirmisher", "dive_pick")),
    "Syndra": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Tristana": (("MID", "BOT"), ("hypercarry_adc", "playmaking_roamer", "split_side_pressure")),
    "Veigar": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Vex": (("MID",), ("playmaking_roamer", "dive_pick")),
    "Viktor": (("MID",), ("control_scaling_mage", "front_to_back")),
    "Xerath": (("MID", "SUPPORT"), ("poke_siege", "control_scaling_mage")),
    "Yasuo": (("MID", "TOP", "BOT"), ("carry_skirmisher", "dive_pick")),
    "Yone": (("MID", "TOP"), ("carry_skirmisher", "split_side_pressure", "dive_pick")),
    "Ziggs": (("BOT", "MID"), ("poke_siege", "control_scaling_mage", "utility_poke_adc")),
    "Zoe": (("MID",), ("poke_siege", "playmaking_roamer")),
    # Bot / ADC
    "Aphelios": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Ashe": (("BOT", "SUPPORT"), ("utility_poke_adc", "dive_pick")),
    "Caitlyn": (("BOT",), ("utility_poke_adc", "poke_siege")),
    "Draven": (("BOT",), ("utility_poke_adc", "carry_skirmisher")),
    "Ezreal": (("BOT",), ("utility_poke_adc", "poke_siege")),
    "Jhin": (("BOT",), ("utility_poke_adc", "dive_pick")),
    "Jinx": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Kai'Sa": (("BOT",), ("hypercarry_adc", "dive_pick")),
    "Kalista": (("BOT",), ("utility_poke_adc", "dive_pick")),
    "Kog'Maw": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Lucian": (("BOT", "MID"), ("hypercarry_adc", "utility_poke_adc")),
    "Miss Fortune": (("BOT",), ("utility_poke_adc", "front_to_back")),
    "Nilah": (("BOT",), ("hypercarry_adc", "dive_pick")),
    "Samira": (("BOT",), ("hypercarry_adc", "dive_pick")),
    "Senna": (("BOT", "SUPPORT"), ("utility_poke_adc", "enchanter_peel")),
    "Sivir": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Smolder": (("BOT", "MID", "TOP"), ("hypercarry_adc", "control_scaling_mage", "front_to_back")),
    "Twitch": (("BOT",), ("hypercarry_adc",)),
    "Varus": (("BOT", "TOP"), ("utility_poke_adc", "poke_siege", "front_to_back")),
    "Vayne": (("BOT", "TOP"), ("hypercarry_adc", "split_side_pressure")),
    "Xayah": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Yunara": (("BOT",), ("hypercarry_adc", "front_to_back")),
    "Zeri": (("BOT",), ("hypercarry_adc", "front_to_back")),
    # Support
    "Alistar": (("SUPPORT",), ("low_econ_engage", "front_to_back")),
    "Bard": (("SUPPORT",), ("playmaking_roamer", "enchanter_peel")),
    "Blitzcrank": (("SUPPORT",), ("low_econ_engage", "dive_pick")),
    "Braum": (("SUPPORT",), ("low_econ_engage", "enchanter_peel", "front_to_back")),
    "Janna": (("SUPPORT",), ("enchanter_peel",)),
    "Leona": (("SUPPORT",), ("low_econ_engage", "dive_pick")),
    "Lulu": (("SUPPORT",), ("enchanter_peel", "front_to_back")),
    "Milio": (("SUPPORT",), ("enchanter_peel", "front_to_back")),
    "Morgana": (("SUPPORT", "JUNGLE"), ("enchanter_peel", "dive_pick")),
    "Nami": (("SUPPORT",), ("enchanter_peel",)),
    "Nautilus": (("SUPPORT",), ("low_econ_engage", "dive_pick")),
    "Pyke": (("SUPPORT",), ("playmaking_roamer", "dive_pick")),
    "Rakan": (("SUPPORT",), ("low_econ_engage", "dive_pick")),
    "Rell": (("SUPPORT", "JUNGLE"), ("low_econ_engage", "dive_pick", "front_to_back")),
    "Renata Glasc": (("SUPPORT",), ("enchanter_peel", "front_to_back")),
    "Seraphine": (("SUPPORT", "BOT", "MID"), ("enchanter_peel", "front_to_back")),
    "Sona": (("SUPPORT",), ("enchanter_peel",)),
    "Soraka": (("SUPPORT",), ("enchanter_peel",)),
    "Swain": (("SUPPORT", "MID", "BOT"), ("front_to_back", "control_scaling_mage")),
    "Tahm Kench": (("SUPPORT", "TOP"), ("enchanter_peel", "weak_side_anchor", "front_to_back")),
    "Taric": (("SUPPORT",), ("enchanter_peel", "front_to_back")),
    "Thresh": (("SUPPORT",), ("low_econ_engage", "enchanter_peel")),
    "Yuumi": (("SUPPORT",), ("enchanter_peel",)),
}

CHAMPION_PROFILES: dict[str, ChampionProfile] = {
    name: ChampionProfile(name=name, roles=roles, archetypes=archetypes)
    for name, (roles, archetypes) in _RAW_CHAMPIONS.items()
}


def get_champion_profile(name: str) -> ChampionProfile:
    """Return canonical ChampionProfile with graceful fallback for unknown/new champs."""
    if name in CHAMPION_PROFILES:
        return CHAMPION_PROFILES[name]
    normalized = name.strip().lower()
    for key, profile in CHAMPION_PROFILES.items():
        if key.lower() == normalized:
            return profile
    return ChampionProfile(name=name, roles=("MID",), archetypes=("front_to_back",))


TRAIT_TAXONOMY: dict[str, TraitDefinition] = {
    # LANING_WAVE_MGMT
    "weak_side_dive_vulnerable": TraitDefinition(
        key="weak_side_dive_vulnerable",
        label="Weak-Side Dive Vulnerable",
        category="LANING_WAVE_MGMT",
        description="Consistently overstays on stacked 3-wave crashes without jungle cover.",
        default_counterplay="Draft strong level-3 dive duo (Top + Jungle) and stack wave 3-4 for 3-man dive.",
        exploited_by_archetypes=("dive_pick", "carry_skirmisher"),
    ),
    "wave_prio_roam_first": TraitDefinition(
        key="wave_prio_roam_first",
        label="Mid/Bot Wave-Prio First Mover",
        category="LANING_WAVE_MGMT",
        description="Prioritizes lane push to arrive 5-8 seconds early to river skirmishes.",
        default_counterplay="Contest wave clear in draft (Azir/Orianna/Varus) or punish roam timers on plates.",
        exploited_by_archetypes=("control_scaling_mage", "utility_poke_adc"),
    ),
    "lane_swap_macro_comfort": TraitDefinition(
        key="lane_swap_macro_comfort",
        label="Proactive Early Lane Swap",
        category="LANING_WAVE_MGMT",
        description="Uses early bot-to-top swaps to dodge bad 2v2 lanes and secure early Void Grubs.",
        default_counterplay="Hold counter-pick for resilient weak-side anchor and track level-1 ward timings.",
        exploited_by_archetypes=("weak_side_anchor",),
    ),
    "greedy_plate_overextension": TraitDefinition(
        key="greedy_plate_overextension",
        label="Greedy Plate Overextension",
        category="LANING_WAVE_MGMT",
        description="Stays for extra turret plates after enemy recall/jungle reset window.",
        default_counterplay="Path support/jungle off base straight to lane bushes to punish greedy plate stays.",
        exploited_by_archetypes=("dive_pick", "playmaking_roamer"),
    ),
    # JUNGLE_PATHING_TEMPO
    "bot_to_top_clear_bias": TraitDefinition(
        key="bot_to_top_clear_bias",
        label="Bot-to-Top Clear Bias",
        category="JUNGLE_PATHING_TEMPO",
        description="Predictably paths bot-to-top to play around Top lane and 6:00 Void Grubs.",
        default_counterplay="Invade bot camps on first clear or draft bot-prio 2v2 to claim uncontested first Drake.",
        exploited_by_archetypes=("utility_poke_adc", "carry_skirmisher"),
    ),
    "top_to_bot_clear_bias": TraitDefinition(
        key="top_to_bot_clear_bias",
        label="Top-to-Bot Clear Bias",
        category="JUNGLE_PATHING_TEMPO",
        description="Predictably paths top-to-bot to accelerate Bot lane and early Dragon stacking.",
        default_counterplay="Draft strong top/mid skirmishers to deny Void Grubs and dive isolated top lane.",
        exploited_by_archetypes=("carry_skirmisher", "dive_pick"),
    ),
    "level_1_late_invade": TraitDefinition(
        key="level_1_late_invade",
        label="Aggressive Level-1 Invade",
        category="JUNGLE_PATHING_TEMPO",
        description="Frequently groups at 1:10-1:25 to split the map or steal opposite buff.",
        default_counterplay="Set 5-point defensive river line at 1:05 and drop late defensive ward at 1:18.",
        exploited_by_archetypes=("low_econ_engage",),
    ),
    "passive_full_clear_tempo": TraitDefinition(
        key="passive_full_clear_tempo",
        label="Passive Full-Clear Jungler",
        category="JUNGLE_PATHING_TEMPO",
        description="Rarely breaks sequence before 3:30 scuttle; prioritizes farm and level-6 spike.",
        default_counterplay="Punish with aggressive level-2/3 lane pressure or vertical invade with mid prio.",
        exploited_by_archetypes=("carry_skirmisher", "playmaking_roamer"),
    ),
    # OBJECTIVE_SETUP_POSTURE
    "early_grubs_overcommit": TraitDefinition(
        key="early_grubs_overcommit",
        label="Early Void Grubs Overcommit",
        category="OBJECTIVE_SETUP_POSTURE",
        description="Forces 6-minute Grubs fights even without mid/top lane priority.",
        default_counterplay="Draft superior level-6 river skirmish comp and trap top-side river choke at 5:45.",
        exploited_by_archetypes=("front_to_back", "playmaking_roamer"),
    ),
    "early_drake_stack_priority": TraitDefinition(
        key="early_drake_stack_priority",
        label="Early Dragon Stack Priority",
        category="OBJECTIVE_SETUP_POSTURE",
        description="Consistently secures first two Drakes by investing bot-side recall tempo at 4:45.",
        default_counterplay="Contest bot push on Wave 8 or trade cross-map Grubs + Top plates decisively.",
        exploited_by_archetypes=("utility_poke_adc", "poke_siege"),
    ),
    "late_objective_setup": TraitDefinition(
        key="late_objective_setup",
        label="Late Objective Setup (Facecheck Risk)",
        category="OBJECTIVE_SETUP_POSTURE",
        description="Arrives <20 seconds before objective spawn, forced to facecheck river chokes.",
        default_counterplay="Reset 55s pre-spawn, clear river vision, and draft pick/burst tools for choke traps.",
        exploited_by_archetypes=("dive_pick", "poke_siege"),
    ),
    "baron_flip_hesitation": TraitDefinition(
        key="baron_flip_hesitation",
        label="Baron Turn / Flip Hesitation",
        category="OBJECTIVE_SETUP_POSTURE",
        description="Starts Baron without cleanly peeling or turning on approaching enemy engage.",
        default_counterplay="Threaten pit wall with AoE engage/poke (Rumble/Orianna/Varus) to force chaotic peel.",
        exploited_by_archetypes=("front_to_back", "poke_siege"),
    ),
    # TEAMFIGHT_POSITIONING
    "front_to_back_discipline": TraitDefinition(
        key="front_to_back_discipline",
        label="Disciplined Front-to-Back Execution",
        category="TEAMFIGHT_POSITIONING",
        description="Strong spacing around peel tanks and scaling carries in 5v5 river fights.",
        default_counterplay="Disrupt with flank/dive angles or split-push side pressure instead of fair 5v5s.",
        exploited_by_archetypes=("dive_pick", "split_side_pressure"),
    ),
    "telegraphed_tp_flank": TraitDefinition(
        key="telegraphed_tp_flank",
        label="Telegraphed TP / Flank Angles",
        category="TEAMFIGHT_POSITIONING",
        description="Relies on predictable deep flank wards before objective fights.",
        default_counterplay="Sweep backline flank wards 30s pre-fight and collapse 5v4 before TP completes.",
        exploited_by_archetypes=("low_econ_engage", "front_to_back"),
    ),
    "carry_forward_tether_greed": TraitDefinition(
        key="carry_forward_tether_greed",
        label="Carry Forward Spacing Greed",
        category="TEAMFIGHT_POSITIONING",
        description="Primary carry steps into flash-engage range when contesting mid wave or poke trades.",
        default_counterplay="Draft reliable point-and-click flash engage (Vi, Nautilus, Skarner, Annie).",
        exploited_by_archetypes=("dive_pick", "low_econ_engage"),
    ),
    "split_engage_desync": TraitDefinition(
        key="split_engage_desync",
        label="Frontline / Backline Engage Desync",
        category="TEAMFIGHT_POSITIONING",
        description="Engage initiates >1 screen ahead of follow-up damage, leaving carries exposed.",
        default_counterplay="Peel initial dive with disengage/enchanter and immediately counter-dive isolated carries.",
        exploited_by_archetypes=("enchanter_peel", "front_to_back"),
    ),
    # VISION_FOG_DISCIPLINE
    "predictable_support_ward_timings": TraitDefinition(
        key="predictable_support_ward_timings",
        label="Predictable Support Ward Timings",
        category="VISION_FOG_DISCIPLINE",
        description="Support walks alone into river tri-brush 40-50s pre-objective without jungle escort.",
        default_counterplay="Set 2-man brush pick at 0:50 pre-objective to force summoners or free numbers advantage.",
        exploited_by_archetypes=("dive_pick", "playmaking_roamer"),
    ),
    "fog_side_lane_discipline": TraitDefinition(
        key="fog_side_lane_discipline",
        label="Strong Fog & Side-Lane Discipline",
        category="VISION_FOG_DISCIPLINE",
        description="Respects missing-enemy timers on sidelanes and rarely dies to unwarded collapses.",
        default_counterplay="Force direct objective tempo rather than relying on solo side-lane pick plays.",
        exploited_by_archetypes=("front_to_back", "poke_siege"),
    ),
    # CHAMPION_COMFORT_EXECUTION
    "low_econ_engage_reliance": TraitDefinition(
        key="low_econ_engage_reliance",
        label="Low-Econ Engage Comfort Reliance",
        category="CHAMPION_COMFORT_EXECUTION",
        description="Team identity heavily relies on utility/tank engage (Sejuani/Maokai/Skarner/Rell).",
        default_counterplay="Pinch engage pool across Fearless Games 1-3 via targeted Phase 1 bans.",
        exploited_by_archetypes=("carry_skirmisher", "front_to_back"),
    ),
    "off_comfort_fearless_drop": TraitDefinition(
        key="off_comfort_fearless_drop",
        label="Fearless Game 3-5 Pool Drop-Off",
        category="CHAMPION_COMFORT_EXECUTION",
        description="Visible execution and win-rate decline once top 2-3 comfort picks are locked out.",
        default_counterplay="Trade comfort picks early in Game 1-2 or target-ban remaining role anchors in Game 3+.",
        exploited_by_archetypes=("dive_pick", "front_to_back"),
    ),
    "flex_pick_priority_strength": TraitDefinition(
        key="flex_pick_priority_strength",
        label="High Flex-Pick Draft Pressure",
        category="CHAMPION_COMFORT_EXECUTION",
        description="Hides solo-lane matchups via multi-role flex picks (Aurora/Jayce/Gragas/Poppy).",
        default_counterplay="Answer with safe blindable flex picks or ban highest-leverage 3-way flex in Phase 1.",
        exploited_by_archetypes=("weak_side_anchor",),
    ),
    # DRAFT_WINCON_EXECUTION
    "blue_side_first_pick_lock": TraitDefinition(
        key="blue_side_first_pick_lock",
        label="Predictable Blue-Side B1 Priority",
        category="DRAFT_WINCON_EXECUTION",
        description="Heavily concentrates Blue-side first pick around a narrow 2-3 champion tier.",
        default_counterplay="Prepare pre-baked R1/R2 counter-pair when leaving B1 open, or target-ban on Red.",
        exploited_by_archetypes=("front_to_back", "dive_pick"),
    ),
    "red_side_r5_counter_reliance": TraitDefinition(
        key="red_side_r5_counter_reliance",
        label="Red-Side R5 Counter-Pick Reliance",
        category="DRAFT_WINCON_EXECUTION",
        description="Holds Top or Mid until R5 to secure lane-dominant counter matchup.",
        default_counterplay="Keep solo-lane flex open through B3 and ban top 2 lane counters in Phase 2.",
        exploited_by_archetypes=("weak_side_anchor", "playmaking_roamer"),
    ),
    "scaling_comp_early_passivity": TraitDefinition(
        key="scaling_comp_early_passivity",
        label="Scaling Comp Early Passivity",
        category="DRAFT_WINCON_EXECUTION",
        description="Concedes early map tempo to reach 2-item/3-item teamfight breakpoints.",
        default_counterplay="Draft high-tempo early skirmish + dive comp to crack turrets before 20 minutes.",
        exploited_by_archetypes=("dive_pick", "carry_skirmisher"),
    ),
}


def canonicalize_trait_key(raw_key: str, category: str) -> str:
    """Map an extracted trait key to a canonical taxonomy key when close, else normalize."""
    cleaned = raw_key.strip().lower().replace("-", "_").replace(" ", "_")
    if cleaned in TRAIT_TAXONOMY:
        return cleaned
    # Token overlap match within same category
    raw_tokens = set(cleaned.split("_"))
    best_key = None
    best_overlap = 0
    for key, defn in TRAIT_TAXONOMY.items():
        if defn.category != category:
            continue
        overlap = len(raw_tokens & set(key.split("_")))
        if overlap > best_overlap:
            best_overlap = overlap
            best_key = key
    if best_key and best_overlap >= 2:
        return best_key
    return cleaned
