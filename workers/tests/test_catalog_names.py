"""Имена моделей на витрине: опечатки и рекламные слова продавцов не доходят до фильтров и подсказок."""
import pytest

from dotavto.catalog import clean_model, match_model


@pytest.mark.parametrize("make,raw,good", [
    ("Škoda", "Qadeak", "Kodiaq"), ("Škoda", "Kodiak", "Kodiaq"), ("BYD", "23000 GA", "другая модель"),
    ("BYD", "Chepion EV605", "Song Plus"), ("BYD", "YAN UP", "Yuan Up"), ("Hyundai", "Ekskavator", "другая модель"),
    ("Isuzu", "NQR71PL Molokovoz", "NQR"), ("Kia", "Sotento 2.5L", "Sorento"), ("Dongfeng", "008 Restayling", "008"),
    ("Chery", "Tigo 7PRO", "Tiggo 7"), ("Chery", "Tiggo", "Tiggo"), ("Zeekr", "9X Obsidion", "9X Obsidian"),
    ("Chevrolet", "Gentra", "Gentra"), ("Li Auto", "L9 Ultra", "L9 Ultra"), ("Kia", "K9", "K9"), ("Mercedes-Benz", "EQE 500", "EQE 500"),
])
def test_clean_model(make, raw, good):
    assert clean_model(make, raw) == good
    assert clean_model(make, good) == good  # повторная чистка ничего не меняет


def test_misspelled_aliases():
    assert match_model("Shkoda Qadeak 2021") == ("skoda", "kodiaq")
    assert match_model("Chery Tiggo 7 Pro") == ("chery", "tiggo-7")
