"""Column description extraction from OpenML dataset descriptions.

The descriptions below are excerpts of real OpenML datasets (ids in the test names), one per
layout the parser has to handle.
"""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from services import openml_metadata
from services.openml_metadata import extract_column_descriptions

IRIS = """**Iris Plants Database**
Predicted attribute: class of iris plant.

### Attribute Information:
    1. sepal length in cm
    2. sepal width in cm
    3. petal length in cm
    4. petal width in cm
    5. class:
       -- Iris Setosa
       -- Iris Versicolour
       -- Iris Virginica"""

CREDIT_G = """**German Credit dataset**
This dataset classifies people described by a set of attributes as good or bad credit risks.

### Attribute description

1. Status of existing checking account, in Deutsche Mark.
2. Duration in months
3. Credit history (credits taken, paid back duly, delays, critical accounts)
4. Purpose of the credit (car, television,...)
5. Credit amount"""

BANK_MARKETING = """### Attribute information
For more information, read [Moro et al., 2011].

Input variables:

- bank client data:

1 - age (numeric)

2 - job : type of job (categorical: "admin.","unknown","unemployed")

3 - marital : marital status (categorical: "married","divorced","single")

- output variable (desired target):

4 - y - has the client subscribed a term deposit? (binary: "yes","no")"""

SICK = """Attribute information:

```
sick, negative.   |  classes

age:    continuous.
sex:    M, F.
on thyroxine:   f, t.
sick:    f, t.
TSH measured:   f, t.
TSH:    continuous.
referral source:  WEST, STMW, SVHC, SVI, SVHD, other.
```"""

KC2 = """### Attribute Information

1. loc             : numeric % McCabe's line count of code
2. v(g)            : numeric % McCabe "cyclomatic complexity"
3. ev(g)           : numeric % McCabe "essential complexity"
4. n               : numeric % Halstead total operators + operands
5. v               : numeric % Halstead "volume"
6. problems        : {false,true} % module has/has not one or more reported defects

### Relevant papers

1. Someone (2004) A paper about defects"""

CAR = """The model evaluates cars according to the following concept structure:

    CAR                      car acceptability
    . PRICE                  overall price
    . . buying               buying price
    . . maint                price of the maintenance
    . . . doors              number of doors
    . . safety               estimated safety of the car
"""

QSAR_BIODEG = """* Attribute Information:

41 molecular descriptors and 1 experimental class:
1) SpMax_L: Leading eigenvalue from Laplace matrix
2) J_Dz(e): Balaban-like index from Barysz matrix weighted by Sanderson electronegativity
3) nHM: Number of heavy atoms
4) experimental class: ready biodegradable (RB) and not ready biodegradable (NRB)


* Relevant Papers:

1) Mansouri, K. (2013). Quantitative Structure - Activity Relationship models."""

ADULT = """Prediction task is to determine whether a person makes over 50K a year.

### Variable description

Variables are all self-explanatory except fnlwgt. This is a proxy for the demographic background.
We use 3 sets of controls. These are:
1.  A single cell estimate of the population 16+ for each state.
2.  Controls for Hispanic Origin by age and sex.
3.  Controls by Race, age and sex.

age of the people is not described here."""


class ExtractColumnDescriptionsTests(unittest.TestCase):
    def test_numbered_names_with_spaces_match_joined_column_names_iris_61(self):
        columns = ["sepallength", "sepalwidth", "petallength", "petalwidth", "class"]

        result = extract_column_descriptions(IRIS, columns)

        self.assertEqual(result["sepallength"], "sepal length in cm")
        self.assertEqual(result["petalwidth"], "petal width in cm")
        self.assertIn("Iris Setosa", result["class"])

    def test_numbered_list_without_names_maps_by_position_credit_g_31(self):
        columns = [
            "checking_status",
            "duration",
            "credit_history",
            "purpose",
            "credit_amount",
            "class",
        ]

        result = extract_column_descriptions(CREDIT_G, columns)

        self.assertEqual(
            result["checking_status"],
            "Status of existing checking account, in Deutsche Mark",
        )
        self.assertEqual(result["credit_amount"], "Credit amount")
        self.assertNotIn("class", result)

    def test_generic_column_names_map_by_position_bank_marketing_1461(self):
        columns = ["V1", "V2", "V3", "Class"]

        result = extract_column_descriptions(BANK_MARKETING, columns)

        self.assertEqual(result["V1"], "age (numeric)")
        self.assertTrue(result["V2"].startswith("job : type of job"))
        self.assertTrue(result["Class"].startswith("y - has the client subscribed"))

    def test_colon_layout_and_underscored_columns_sick_38(self):
        columns = [
            "age",
            "sex",
            "on_thyroxine",
            "sick",
            "TSH_measured",
            "TSH",
            "referral_source",
            "Class",
        ]

        result = extract_column_descriptions(SICK, columns)

        self.assertEqual(result["age"], "continuous")
        self.assertEqual(result["on_thyroxine"], "f, t")
        # "sick, negative. | classes" is the class list, not the "sick" column.
        self.assertEqual(result["sick"], "f, t")
        self.assertEqual(result["TSH_measured"], "f, t")
        self.assertEqual(result["TSH"], "continuous")
        self.assertTrue(result["referral_source"].startswith("WEST"))

    def test_short_and_symbolic_names_kc2_1063(self):
        columns = ["loc", "v(g)", "ev(g)", "n", "v", "problems"]

        result = extract_column_descriptions(KC2, columns)

        self.assertEqual(result["loc"], "numeric % McCabe's line count of code")
        self.assertIn("cyclomatic", result["v(g)"])
        self.assertIn("essential", result["ev(g)"])
        self.assertIn("total operators", result["n"])
        self.assertIn("volume", result["v"])
        self.assertIn("reported defects", result["problems"])

    def test_parenthesis_numbering_stops_at_next_section_qsar_biodeg_1494(self):
        columns = ["V1", "V2", "V3", "Class"]

        result = extract_column_descriptions(QSAR_BIODEG, columns)

        self.assertEqual(
            result["V1"], "SpMax_L: Leading eigenvalue from Laplace matrix"
        )
        self.assertTrue(result["Class"].startswith("experimental class"))

    def test_tree_layout_without_heading_car_40975(self):
        columns = ["buying", "maint", "doors", "persons", "safety", "class"]

        result = extract_column_descriptions(CAR, columns)

        self.assertEqual(result["buying"], "buying price")
        self.assertEqual(result["doors"], "number of doors")
        self.assertNotIn("persons", result)
        self.assertNotIn("class", result)

    def test_unrelated_numbered_list_and_prose_are_not_used_adult_1590(self):
        columns = ["age", "workclass", "fnlwgt", "education", "class"]

        self.assertEqual(extract_column_descriptions(ADULT, columns), {})

    def test_empty_description(self):
        self.assertEqual(extract_column_descriptions(None, ["a"]), {})
        self.assertEqual(extract_column_descriptions("", ["a"]), {})


class GetOpenMLColumnsTests(unittest.TestCase):
    def _dataset(self, **overrides):
        features = {
            0: SimpleNamespace(name="row"),
            1: SimpleNamespace(name="sepallength"),
            2: SimpleNamespace(name="sepalwidth"),
            3: SimpleNamespace(name="petallength"),
            4: SimpleNamespace(name="petalwidth"),
            5: SimpleNamespace(name="class"),
        }
        values = {
            "features": features,
            "default_target_attribute": "class",
            "ignore_attribute": None,
            "row_id_attribute": "row",
            "description": IRIS,
        }
        values.update(overrides)
        return SimpleNamespace(**values)

    def test_reads_metadata_only_and_skips_row_id(self):
        task = SimpleNamespace(dataset_id=61)
        dataset = self._dataset()
        with (
            patch.object(
                openml_metadata.openml.tasks, "get_task", return_value=task
            ) as get_task,
            patch.object(
                openml_metadata.openml.datasets, "get_dataset", return_value=dataset
            ) as get_dataset,
        ):
            response = openml_metadata.get_openml_columns(59)

        get_task.assert_called_once_with(59, download_splits=False)
        self.assertFalse(get_dataset.call_args.kwargs["download_data"])
        self.assertEqual(
            response.columns,
            ["sepallength", "sepalwidth", "petallength", "petalwidth", "class"],
        )
        self.assertEqual(response.label_column, "class")
        by_name = {item.name: item.description for item in response.columns_info}
        self.assertEqual(by_name["sepalwidth"], "sepal width in cm")
        self.assertIsNotNone(response.dataset_description)

    def test_columns_without_description_are_none(self):
        task = SimpleNamespace(dataset_id=61)
        dataset = self._dataset(description="No attribute list here.")
        with (
            patch.object(openml_metadata.openml.tasks, "get_task", return_value=task),
            patch.object(
                openml_metadata.openml.datasets, "get_dataset", return_value=dataset
            ),
        ):
            response = openml_metadata.get_openml_columns(59)

        self.assertTrue(all(item.description is None for item in response.columns_info))


if __name__ == "__main__":
    unittest.main()
