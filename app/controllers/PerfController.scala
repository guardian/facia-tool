package controllers

import net.logstash.logback.marker.Markers
import play.api.libs.json._

import java.security.MessageDigest
import scala.jdk.CollectionConverters._

/** Receives sampled performance telemetry from the fronts client and writes
  * each record as one structured log line, so it can be queried in ELK.
  */
class PerfController(deps: BaseFaciaControllerComponents)
    extends BaseFaciaController(deps) {

  import PerfController._

  def log = AccessAPIAuthAction(parse.json) { request =>
    (request.body \ "records").validate[Seq[JsObject]] match {
      case JsSuccess(records, _) if records.size <= MaxRecords =>
        val userHash = hashEmail(request.user.email)
        records.foreach { record =>
          logger.underlyingLogger.info(
            Markers.appendEntries(toMarkerFields(record, userHash).asJava),
            "Fronts tool: perf"
          )
        }
        NoContent
      case JsSuccess(_, _) =>
        Status(REQUEST_ENTITY_TOO_LARGE)(s"At most $MaxRecords records")
      case JsError(_) => BadRequest("Expected {\"records\": [...]}")
    }
  }
}

object PerfController {
  val MaxRecords = 200

  // The email is hashed so the logs can group by user without storing who they are.
  def hashEmail(email: String): String =
    MessageDigest
      .getInstance("SHA-256")
      .digest(email.getBytes("UTF-8"))
      .take(6)
      .map("%02x".format(_))
      .mkString

  /** Flattens scalar values only, prefixed so they cannot clash with other log
    * fields. Nested values are dropped to keep the log schema flat. Whole
    * numbers are written as longs so that Elasticsearch does not map them as
    * floats, which would round values such as epoch milliseconds.
    */
  def toMarkerFields(
      record: JsObject,
      userHash: String
  ): Map[String, Any] =
    record.fields.collect {
      case (key, JsString(value)) => s"perf_$key" -> (value: Any)
      case (key, JsNumber(value)) if value.isWhole =>
        s"perf_$key" -> (value.toLong: Any)
      case (key, JsNumber(value))  => s"perf_$key" -> (value.toDouble: Any)
      case (key, JsBoolean(value)) => s"perf_$key" -> (value: Any)
    }.toMap + ("perf_userHash" -> userHash)
}
