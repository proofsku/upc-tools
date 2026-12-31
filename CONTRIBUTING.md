# Contributing

## Report a wrong verdict

Open an [issue](https://github.com/proofsku/upc-tools/issues) with the exact value, the language and version you use, what you got and what you expected. Remove anything private from supplier data first.

## Change the code

`js` and `python` hold the same logic and must give the same answers, so change both.

Run the tests:

```
cd js && node --test
cd python && PYTHONPATH=src python3 -m unittest discover -s tests
```

Both test suites read `testdata/codes.json`. Each entry has an `input` and the expected `verdict`, `description` and `conversion`. Add an entry for every new case, and check the expected result by hand instead of copying the output of the code.

The packages have no runtime dependencies, and it should stay that way.

Add a line to `CHANGELOG.md` when users can notice the change.
