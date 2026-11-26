"""Indian-diet meal planner, movement plan and goal progress. General wellness guidance, not medical advice."""
import random
from statistics import mean

# (name, diet, cost 1-3, note). diet: veg < egg < nonveg  (a veg eater only gets veg; egg eater gets veg+egg)
MEALS = {
    "breakfast": [
        ("Moong dal chilla with mint chutney", "veg", 1, "High protein, steady energy"),
        ("Vegetable besan chilla", "veg", 1, "Protein and fibre"),
        ("Vegetable poha with peanuts", "veg", 1, "Light; add peanuts for protein"),
        ("Ragi dosa with sambar", "veg", 1, "Ragi is high in fibre and calcium"),
        ("Oats and vegetable idli with sambar", "veg", 1, "Fibre-rich, lower glycaemic load"),
        ("Foxtail millet upma with vegetables", "veg", 2, "Millets digest slowly"),
        ("Paneer bhurji with a multigrain roti", "veg", 2, "Protein-rich start"),
        ("Dalia (broken wheat) porridge with nuts", "veg", 1, "Slow-release carbohydrates"),
        ("Curd with chia seeds and a seasonal fruit", "veg", 1, "Protein, fibre and probiotics"),
        ("Masala omelette with whole-wheat toast", "egg", 1, "Protein-rich"),
        ("Boiled eggs with sautéed vegetables", "egg", 1, "Protein with fibre"),
    ],
    "lunch": [
        ("Rajma with brown rice and cucumber raita", "veg", 1, "Pulses lower the glycaemic load"),
        ("Chana masala with jowar roti and salad", "veg", 1, "Fibre and protein"),
        ("Palak dal, multigrain roti and beans sabzi", "veg", 1, "Iron-rich greens"),
        ("Vegetable khichdi with curd", "veg", 1, "Comforting, easy to digest"),
        ("Sambar with a little rice and vegetable poriyal", "veg", 1, "Lentils plus vegetables"),
        ("Lauki chana dal with roti and salad", "veg", 1, "Light and filling"),
        ("Soya chunk pulao with raita", "veg", 2, "High protein"),
        ("Paneer tikka salad bowl with one roti", "veg", 2, "Protein and crunch"),
        ("Egg curry with roti and salad", "egg", 2, "Protein-rich"),
        ("Chicken curry (light gravy), roti and cucumber salad", "nonveg", 2, "Lean protein"),
        ("Fish curry with brown rice and greens", "nonveg", 3, "Omega-3 fats from fish"),
    ],
    "snack": [
        ("Roasted chana", "veg", 1, "Protein and fibre"), ("A small handful of mixed nuts and seeds", "veg", 2, "Healthy fats"),
        ("Guava or apple slices", "veg", 1, "Fruit with fibre"), ("Chaas (spiced buttermilk)", "veg", 1, "Cooling and light"),
        ("Sprouts chaat", "veg", 1, "Protein and vitamin C"), ("Roasted makhana", "veg", 2, "Light, crunchy"),
        ("Cucumber and carrot sticks with hummus", "veg", 2, "Fibre with protein"), ("One boiled egg", "egg", 1, "Quick protein"),
    ],
    "dinner": [
        ("Moong dal soup, one roti and a vegetable sabzi", "veg", 1, "Light evening meal"),
        ("Bhindi sabzi, dal and one roti", "veg", 1, "Fibre-rich"),
        ("Paneer or tofu bhurji with a large salad", "veg", 2, "High protein, low carbohydrate"),
        ("Methi thepla with curd", "veg", 1, "Fenugreek greens"),
        ("Millet khichdi with curd", "veg", 1, "Slow-digesting grains"),
        ("Stir-fried vegetables with tofu", "veg", 2, "Light and protein-rich"),
        ("Lauki dal with one roti", "veg", 1, "Gentle on digestion"),
        ("Egg bhurji with roti and salad", "egg", 1, "Quick protein"),
        ("Grilled chicken with sautéed vegetables", "nonveg", 3, "Lean protein"),
        ("Grilled fish with sautéed vegetables", "nonveg", 3, "Omega-3 fats from fish"),
    ],
}
RANK = {"veg": 0, "egg": 1, "nonveg": 2}
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
PRINCIPLES = [
    "Choose slow-digesting carbohydrates (millets, oats, brown rice, whole-wheat roti) over refined flour and sugar.",
    "Add protein and fibre to every meal: dal, chana, rajma, curd, paneer, eggs or fish, and plenty of vegetables.",
    "Keep sweets, sugary drinks and deep-fried snacks occasional rather than daily.",
    "Eat at regular times and avoid long gaps that lead to heavy cravings.",
    "Drink water through the day. If you have diabetes, thyroid problems or other conditions, check changes with a doctor or dietitian.",
]


def meal_plan(diet: str, budget: int, seed: int) -> dict:
    rng = random.Random(seed)
    cap = RANK.get(diet, 0)
    pools = {}
    for slot, items in MEALS.items():
        ok = [m for m in items if RANK[m[1]] <= cap and m[2] <= budget] or [m for m in items if RANK[m[1]] <= cap]
        rng.shuffle(ok); pools[slot] = ok
    days = []
    keys = ("paneer", "tofu", "egg", "chicken", "fish", "soya")
    for i, day in enumerate(DAYS):
        row, used = {"day": day}, set()
        for slot, ok in pools.items():
            pick = ok[i % len(ok)]
            for off in range(len(ok)):
                cand = ok[(i + off) % len(ok)]
                kw = {k for k in keys if k in cand[0].lower()}
                if not (kw & used):
                    pick = cand; break
            used |= {k for k in keys if k in pick[0].lower()}
            row[slot] = {"name": pick[0], "note": pick[3]}
        days.append(row)
    return {"diet": diet, "budget": budget, "seed": seed, "days": days, "principles": PRINCIPLES}


YOGA = [
    ("Surya Namaskar (gentle, 3 to 6 rounds)", "Warms up the whole body"),
    ("Baddha Konasana (butterfly pose)", "Opens hips and pelvis"), ("Bhujangasana (cobra pose)", "Gently stretches the abdomen and back"),
    ("Setu Bandhasana (bridge pose)", "Strengthens back and glutes"), ("Balasana (child's pose)", "Calms the mind"),
    ("Anulom Vilom breathing (5 minutes)", "Slow breathing to help with stress"),
]
PLANS = {
    "beginner": [("Brisk walk", 25), ("Yoga flow", 20), ("Rest or gentle stretching", 0), ("Walk plus light strength (squats, wall push-ups)", 30),
                 ("Yoga and breathing", 20), ("Longer walk or dance", 35), ("Rest", 0)],
    "intermediate": [("Brisk walk or light jog", 35), ("Strength training", 30), ("Yoga flow", 25), ("Interval walk (1 min fast, 2 min easy)", 30),
                     ("Strength training", 30), ("Long walk, cycling or swimming", 45), ("Rest or gentle yoga", 15)],
}


def exercise_plan(level: str) -> dict:
    plan = PLANS.get(level, PLANS["beginner"])
    return {"level": level, "days": [{"day": d, "activity": a, "minutes": m} for d, (a, m) in zip(DAYS, plan)],
            "yoga": [{"name": n, "benefit": b} for n, b in YOGA],
            "tips": ["Aim for about 150 minutes of moderate activity a week, built up gradually.",
                     "Strength training twice a week helps your body use insulin better.",
                     "Check with a doctor first if you have knee or back problems, are pregnant, or have a heart condition."]}


DEFAULT_GOALS = {"water": 8, "sleep": 8, "exercise": 30}


def goal_progress(goals: dict, rows: list[dict]) -> dict:
    g = {**DEFAULT_GOALS, **(goals or {})}
    def avg(f): 
        v = [r[f] for r in rows if r[f] is not None]; return round(mean(v), 1) if v else None
    def met(f, target): 
        v = [r for r in rows if r[f] is not None]; return round(100 * sum(1 for r in v if r[f] >= target) / len(v)) if v else 0
    return {"goals": g, "days_logged": len(rows),
            "water": {"avg": avg("water"), "target": g["water"], "met_percent": met("water", g["water"])},
            "sleep": {"avg": avg("sleep_hours"), "target": g["sleep"], "met_percent": met("sleep_hours", g["sleep"])},
            "exercise": {"avg": avg("exercise_min"), "target": g["exercise"], "met_percent": met("exercise_min", g["exercise"])}}
