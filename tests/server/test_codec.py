from __future__ import annotations

import json
import random

from hypothesis import given, settings
from hypothesis import strategies as st

from engine.game import apply, current_actions, new_game
from engine.state import Phase
from server.codec import state_from_json, state_to_json


@settings(max_examples=60, deadline=None)
@given(
    num_players=st.sampled_from([3, 4, 5]),
    seed=st.integers(min_value=0, max_value=2**32 - 1),
    chooser=st.randoms(use_true_random=False),
)
def test_roundtrip_through_json_for_every_reachable_state(
    num_players: int, seed: int, chooser: random.Random
) -> None:
    rng = random.Random(seed)
    state, _ = new_game(num_players, rng)
    for _ in range(300):
        text = json.dumps(state_to_json(state))
        assert state_from_json(json.loads(text)) == state
        if state.phase is Phase.ENDE:
            break
        state, _ = apply(state, chooser.choice(current_actions(state)), rng)
