package controllers

import org.scalatest.{FreeSpec, Matchers}
import play.api.libs.json.Json

class PerfControllerTest extends FreeSpec with Matchers {
  "toMarkerFields" - {
    "keeps scalar values with a perf_ prefix and adds the user hash" in {
      val record = Json.obj(
        "type" -> "action",
        "durationMs" -> 12.5,
        "sampled" -> true
      )
      PerfController.toMarkerFields(record, "abc") shouldBe Map(
        "perf_type" -> "action",
        "perf_durationMs" -> 12.5,
        "perf_sampled" -> true,
        "perf_userHash" -> "abc"
      )
    }

    "drops nested values" in {
      val record = Json.obj("type" -> "x", "nested" -> Json.obj("a" -> 1))
      PerfController.toMarkerFields(record, "abc").keySet shouldBe Set(
        "perf_type",
        "perf_userHash"
      )
    }
  }

  "hashEmail" - {
    "is stable and does not contain the email" in {
      val hash = PerfController.hashEmail("a.b@guardian.co.uk")
      hash shouldBe PerfController.hashEmail("a.b@guardian.co.uk")
      hash should have length 12
    }
  }
}
