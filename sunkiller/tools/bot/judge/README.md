# The picture judge

Answers one question: **would a picture of our game fall into the group of AAA pictures, and if not, which part gives it away?** It marks light, shadow, air,
material, detail and colour one by one. It is a help for the eye, never a replacement: every result is also looked at next to real AAA pictures.

## How it was taught

* 426 games from their public store pages, sorted into cheap, mid-size and AAA by what is known about the studio and the budget, not by looks. A fourth group,
  "soft", holds cheap games that look better than their neighbours; it is never used for learning.
* The pictures themselves are **not** in this repository, and are only used for looking and measuring. What stays is a list of the games (`games.json`) and a few
  hundred thousand numbers (`judge.npz`).
* Three kinds of evidence: what two public picture models see (`look`), what `measure.py` measures (`craft`), and how well words about good and bad rendering fit
  (`words`). How much each is worth is learned on games none of them has seen.

## Not fooling oneself

* Games of one series are never split between learning and testing.
* 86 games, picked by chance, were locked away before anything was learned. They are opened once, with `learn.py --final`, when nothing will be changed any more.
* Store pictures of big games show fewer bars and menus, and more people. That says nothing about quality, so pictures are weighed until this is spread evenly over
  all groups, and whatever is left of it is held at the mean when judging.
* Everybody is measured the same: black bars off, 1280 × 720 out of the middle, the same squeeze.
* A mark says where a picture stands **among AAA pictures**: 50 is the middle one, below 25 it falls out of the group.
* The number is never chased. A change that lifts the mark and looks worse is thrown out.

## Use

```
JUDGE=<folder with models/> python tools/bot/judge/judge.py stair=a.png village=b.png
```

`models/` holds `siglip2` (google/siglip2-base-patch16-256), `dinov2` (facebook/dinov2-base) and `depth` (Depth Anything V2 small), each as
`config.json` and `model.safetensors`.

| File | What it does |
|---|---|
| `judge.py` | marks pictures; `Kept` is the finished judge for other tools |
| `learn.py` | teaches, tests on unseen games, `--save judge.npz`, `--final` |
| `study.py` | joins all numbers of the study into one table |
| `measure.py` | the measured numbers |
| `games.json` | every game with its group, its series, its kind of look, and whether it is locked away |
