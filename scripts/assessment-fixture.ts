import { assessmentFixture } from "../fixtures/development/assessment";
// Writes only explicitly synthetic content. Pipe to assessment:import; does not mutate DB.
console.log(JSON.stringify(assessmentFixture()));
