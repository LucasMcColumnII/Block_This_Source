# BlockThisSource!: Extension Program as a Potential Solution for Restoring Focus & Concentration in a Digital Setting

BlockThisSource! is a Chrome (Manifest V3) extension aimed to block distracting and harmful websites
based on category, with schedules, daily limits, Strict Mode, and a warning screen that logs every attempt for evaluation.

## Loading Instructions

1. Visit https://github.com/LucasMcColumnII/Block_This_Source.git, and download ZIP file by clicking on the "<>Code" dropdown button
2. Extract the ZIP file
3. Enter `chrome://extensions` on the Chrome adjustment browser (Brave, Chrome, Opera, etc.), and turn on Developer Mode
4. Once Developer Mode is on, click Load unpacked → choose subdirectory Block_This_Source-main from inside of the main folder Block_This_Source-main.
5. Finally, click the toolbar icon for the popup; "Open dashboard" opens the full settings window.

WARNING: Until Step 3 is completed, the UI will display but it doesn't save the information.


## Architectural Design of the Chrome MV3 Extension

![alt text](BlockThisSource_Architecture.png)

## Commands to Enter when performing evaluations from Python scripts

Accessibility.py
```
python Accessibilty.py    #Finds the number of violations per page -- light and dark themed -- with the percentage of page + theme combinations with zero violations
```

Bypass_resistance.py
```
python Bypass_resistance.py   #Calculates block rate by type of variant, and provides overall block rate and false positive rate into a .png file
```

compute_metrics.py
```
python compute_metrics.py labeled_urls_short_list.csv ../lists   # Optional: To compute metrics given from a small set of urls
python compute_metrics.py labeled_urls_long_list.csv ../lists   # Widely used for the project, to compute metrics from a larger set of urls (217 to be exact; 140 are vulnerable and 77 are safe)
```

Feature_correctness.py
```
python Feature_correctness.py schedules strict  # Provides pass rates for schedule window tests and strict mode tests
```

List_coverage.py
```
python List_coverage.py  #Provides the list size, reference size, Tranco reference size, and coverages(share of) & number of popular blocked sites, k = 25, 100, and 500 
```

Performance.py
```
python Performance.py A   # Calculating overhead rate
python Performance.py B   # Calculating redirect latency
python Performance.py C   # Testing for when the rule is rebuilt
```