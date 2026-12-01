# RepairTech

RepairTrack is a web-based intake and ticket-tracking system for small IT repair businesses. It lets staff log incoming devices, track repair status through each stage of the workflow, and give customers a clear point of reference for when their device will be ready.

## Development

The status workflow is in `src/status.js`. The tests for that feature are in `test/status.test.js`.

You will need Node.js 20 or newer to run the project tests.

Run the tests with:

```bash
npm test
```

To run the tests with Node's built-in coverage report:

```bash
npm run test:coverage
```

The status functions are kept separate from the user interface so the workflow rules can be tested directly. The implementation follows the behavior described in [spec.md](./spec.md).
