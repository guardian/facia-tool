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

    "writes whole numbers as longs so large values such as epoch milliseconds keep their precision" in {
      val record = Json.obj("ts" -> 1796318571528L, "count" -> 1, "ms" -> 12.5)
      PerfController.toMarkerFields(record, "abc") should contain allOf (
        "perf_ts" -> 1796318571528L,
        "perf_count" -> 1L,
        "perf_ms" -> 12.5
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
