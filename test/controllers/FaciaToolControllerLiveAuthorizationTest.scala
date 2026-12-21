package controllers

import com.gu.facia.client.models.{CollectionJson, ConfigJson, FrontJson, Trail}
import com.gu.pandomainauth.{PanDomainAuthSettingsRefresher, S3BucketLoader}
import com.gu.pandomainauth.model.{AuthenticatedUser, User}
import com.gu.permissions.PermissionsProvider
import conf.ApplicationConfiguration
import frontsapi.model.UpdateActions
import org.apache.pekko.stream.Materializer
import org.joda.time.DateTime
import org.mockito.ArgumentMatchers.{any, anyString}
import org.mockito.Mockito.{mockingDetails, reset, times, verify, when}
import org.scalatest.{BeforeAndAfterAll, BeforeAndAfterEach, FreeSpec, Matchers}
import org.scalatestplus.mockito.MockitoSugar
import permissions.Permissions
import play.api.ApplicationLoader
import play.api.libs.json.Json
import play.api.routing.Router
import play.api.test.FakeRequest
import play.api.test.Helpers._
import services._
import tools.{FaciaApi, FaciaApiIO}
import updates.{
  BreakingNewsUpdate,
  Remove,
  StructuredLogger,
  Update,
  UpdateAndRemove,
  UpdateList,
  UpdateMessage,
  V2Update
}
import util.{AccessDenied, AccessGranted, Acl}

import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets
import java.security.KeyPairGenerator
import java.time.Instant
import java.util.Base64
import java.util.concurrent.atomic.AtomicReference
import scala.jdk.CollectionConverters._
import scala.concurrent.{Await, Future}
import scala.concurrent.duration._

class FaciaToolControllerLiveAuthorizationTest
    extends FreeSpec
    with Matchers
    with MockitoSugar
    with BeforeAndAfterAll
    with BeforeAndAfterEach {
  private val email = "test.editor@guardian.co.uk"
  private val permissions = mock[PermissionsProvider]

  private val acl = new Acl(permissions)
  private val configAgent = mock[ConfigAgent]
  private val updateActions = mock[UpdateActions]
  private val faciaPress = mock[FaciaPress]
  private val structuredLogger = mock[StructuredLogger]
  private val faciaApiIO = mock[FaciaApiIO]
  private val collectionService = mock[CollectionService]
  private val s3FrontsApi = mock[S3FrontsApi]
  private val faciaPressTopic = mock[FaciaPressTopic]

  override protected def beforeEach(): Unit = {
    super.beforeEach()
    reset(
      permissions,
      configAgent,
      updateActions,
      faciaPress,
      structuredLogger,
      faciaApiIO,
      collectionService,
      s3FrontsApi,
      faciaPressTopic
    )
    when(permissions.hasPermission(Permissions.FrontsAccess, email))
      .thenReturn(true)
    when(permissions.hasPermission(Permissions.EditEditorialFronts, email))
      .thenReturn(true)
  }

  private lazy val components = new BaseFaciaControllerComponents(
    ApplicationLoader.Context.create(play.api.Environment.simple())
  ) {
    override val config =
      new ApplicationConfiguration(context.initialConfiguration, isProd = false)
    override lazy val permissions: PermissionsProvider =
      FaciaToolControllerLiveAuthorizationTest.this.permissions
    override lazy val router: Router = Router.empty
    override lazy val httpFilters = Seq.empty
    override lazy val panDomainSettings: PanDomainAuthSettingsRefresher = {
      val generator = KeyPairGenerator.getInstance("RSA")
      generator.initialize(2048)
      val keyPair = generator.generateKeyPair()
      val encoder = Base64.getEncoder
      val settings =
        s"""publicKey=${encoder.encodeToString(keyPair.getPublic.getEncoded)}
privateKey=${encoder.encodeToString(keyPair.getPrivate.getEncoded)}
cookieName=live-authorization-test-auth
clientId=test-client-id
clientSecret=test-client-secret
discoveryDocumentUrl=https://example.test/.well-known/openid-configuration
"""
      PanDomainAuthSettingsRefresher(
        domain = "local.dev-gutools.co.uk",
        system = "fronts",
        s3BucketLoader = new S3BucketLoader {
          override def inputStreamFetching(path: String): ByteArrayInputStream =
            new ByteArrayInputStream(settings.getBytes(StandardCharsets.UTF_8))
        }
      )
    }
  }

  implicit private lazy val materializer: Materializer = components.materializer
  private lazy val controller = new FaciaToolController(
    acl,
    mock[FrontsApi],
    collectionService,
    faciaApiIO,
    updateActions,
    mock[BreakingNewsUpdate],
    structuredLogger,
    faciaPress,
    faciaPressTopic,
    configAgent,
    s3FrontsApi,
    components
  )(components.executionContext)
  private lazy val v2DiscardController = new FaciaToolV2Controller(
    acl,
    structuredLogger,
    faciaPress,
    updateActions,
    configAgent,
    collectionService,
    faciaApiIO,
    components
  )(components.executionContext)
  private lazy val authCookie = controller.generateCookie(
    AuthenticatedUser(
      user = User("Test", "Editor", email, None),
      authenticatingSystem = "fronts",
      authenticatedIn = Set("fronts"),
      expires = Instant.now().plusSeconds(3600),
      multiFactor = true
    )
  )

  private def configureV1(
      editorialIds: List[String],
      commercialIds: List[String] = Nil,
      breakingNewsIds: List[String] = Nil
  ): Unit = {
    def front(ids: List[String], priority: String): FrontJson =
      FrontJson(
        ids,
        None,
        None,
        Some("Test front"),
        None,
        None,
        None,
        None,
        None,
        None,
        Some(priority),
        None,
        None,
        None
      )

    when(configAgent.get).thenReturn(
      Some(
        ConfigJson(
          Map(
            "editorial" -> front(editorialIds, "editorial"),
            "commercial" -> front(commercialIds, "commercial"),
            components.config.faciatool.breakingNewsFront -> front(
              breakingNewsIds,
              "editorial"
            )
          ),
          Map.empty
        )
      )
    )
    val collection = CollectionJson(
      List(Trail("article", 0, Some("Test Editor"), None, None)),
      Some(List(Trail("draft", 0, Some("Test Editor"), None, None))),
      None,
      new DateTime(0),
      "Test Editor",
      email,
      None,
      None,
      None,
      None
    )
    when(
      updateActions.updateCollectionList(
        anyString(),
        any(classOf[UpdateList]),
        any(classOf[User])
      )
    ).thenReturn(Future.successful(Some(collection)))
    when(
      updateActions.updateCollectionFilter(
        anyString(),
        any(classOf[UpdateList]),
        any(classOf[User])
      )
    ).thenReturn(Future.successful(Some(collection)))
    when(faciaPress.press(any(classOf[PressCommand])))
      .thenReturn(Future.successful(Nil))
  }

  private def edit(id: String, live: Boolean, draft: Boolean): UpdateList =
    UpdateList(id, "article", None, None, None, live, draft)

  private def submitV1(update: UpdateMessage) =
    call(
      controller.collectionEdits(),
      FakeRequest(POST, "/edits")
        .withCookies(authCookie)
        .withJsonBody(Json.toJson(update))
    )

  private def configureTreats(
      editorialIds: List[String],
      commercialIds: List[String] = Nil
  ): Unit = {
    configureV1(editorialIds, commercialIds)
    val collection = CollectionJson(
      Nil,
      None,
      None,
      new DateTime(0),
      "Test Editor",
      email,
      None,
      None,
      None,
      None
    )
    when(
      updateActions.updateTreats(
        anyString(),
        any(classOf[UpdateList]),
        any(classOf[User])
      )
    ).thenReturn(Future.successful(Some(collection)))
    when(
      updateActions.removeTreats(
        anyString(),
        any(classOf[UpdateList]),
        any(classOf[User])
      )
    ).thenReturn(Future.successful(Some(collection)))
  }

  private def submitTreats(collectionId: String, update: UpdateMessage) =
    call(
      controller.treatEdits(collectionId),
      FakeRequest(POST, s"/treats/$collectionId")
        .withCookies(authCookie)
        .withJsonBody(Json.toJson(update))
    )

  private def presses: List[PressCommand] =
    mockingDetails(faciaPress).getInvocations.asScala.toList
      .map(_.getArgument[PressCommand](0))

  private def discardLogCount: Int =
    mockingDetails(structuredLogger).getInvocations.asScala.count(
      _.getMethod.getName == "putLog"
    )

  private def assertDeniedWithoutEffects(
      result: scala.concurrent.Future[play.api.mvc.Result]
  ): Unit = {
    val responseStatus = status(result)
    (
      responseStatus,
      mockingDetails(updateActions).getInvocations.size(),
      mockingDetails(faciaApiIO).getInvocations.size(),
      mockingDetails(s3FrontsApi).getInvocations.size(),
      presses,
      mockingDetails(faciaPressTopic).getInvocations.size(),
      mockingDetails(structuredLogger).getInvocations.size()
    ) shouldBe ((UNAUTHORIZED, 0, 0, 0, Nil, 0, 0))
  }

  "collection authorization with an unavailable configuration" - {
    val update = edit("target", live = false, draft = true)
    val removal = edit("other", live = false, draft = true)
    val collection = CollectionJson(
      Nil,
      None,
      None,
      new DateTime(0),
      "Editor",
      email,
      None,
      None,
      None,
      None
    )
    val operations = List(
      "V1 collection read" -> (() =>
        call(
          controller.getCollection("target"),
          FakeRequest(GET, "/collection/target").withCookies(authCookie)
        )
      ),
      "V1 publish" -> (() =>
        call(
          controller.publishCollection("target"),
          FakeRequest(POST, "/collection/publish/target").withCookies(
            authCookie
          )
        )
      ),
      "V1 discard" -> (() =>
        call(
          controller.discardCollection("target"),
          FakeRequest(POST, "/collection/discard/target").withCookies(
            authCookie
          )
        )
      ),
      "V1 treats" -> (() => submitTreats("target", Update(update))),
      "V1 combined edit" -> (() => submitV1(UpdateAndRemove(update, removal))),
      "V2 edit" -> (() =>
        call(
          v2DiscardController.collectionEdits(),
          FakeRequest(POST, "/v2Edits")
            .withCookies(authCookie)
            .withJsonBody(Json.toJson(V2Update("target", collection)))
        )
      ),
      "V2 discard" -> (() =>
        call(
          v2DiscardController.discardCollection("target"),
          FakeRequest(POST, "/collection/v2Discard/target")
            .withCookies(authCookie)
        )
      ),
      "V2 multi-collection read" -> (() =>
        call(
          v2DiscardController.getCollections(),
          FakeRequest(POST, "/v2/collections")
            .withCookies(authCookie)
            .withJsonBody(
              Json.toJson(
                List(
                  CollectionSpec("target", None),
                  CollectionSpec("other", None)
                )
              )
            )
        )
      )
    )

    operations.foreach { case (name, submit) =>
      s"rejects $name before accessing or changing collections" in {
        configureV1(List("target", "other"))
        when(configAgent.get).thenReturn(None)

        status(submit()) shouldBe SERVICE_UNAVAILABLE
        mockingDetails(collectionService).getInvocations.size() shouldBe 0
        mockingDetails(updateActions).getInvocations.size() shouldBe 0
        mockingDetails(faciaApiIO).getInvocations.size() shouldBe 0
        mockingDetails(s3FrontsApi).getInvocations.size() shouldBe 0
        presses shouldBe Nil
        mockingDetails(faciaPressTopic).getInvocations.size() shouldBe 0
        mockingDetails(structuredLogger).getInvocations.size() shouldBe 0
      }
    }

    "uses one snapshot for breaking-news and collection checks" in {
      configureV1(List("target"), breakingNewsIds = List("target"))
      val restrictedConfig = configAgent.get
      configureV1(List("target"))
      val unrestrictedConfig = configAgent.get
      reset(configAgent)
      when(configAgent.get).thenReturn(restrictedConfig, unrestrictedConfig)

      assertDeniedWithoutEffects(submitV1(Update(update)))
      verify(configAgent, times(1)).get
    }

    "uses one snapshot across breaking-news, edit and launch checks" in {
      configureV1(List("target"))
      val initialConfig = configAgent.get
      configureV1(Nil, List("target"), breakingNewsIds = List("target"))
      val laterConfig = configAgent.get
      reset(configAgent)
      when(configAgent.get).thenReturn(initialConfig, laterConfig)
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)

      status(
        submitV1(Update(edit("target", live = true, draft = false)))
      ) shouldBe OK
      verify(configAgent, times(1)).get
      mockingDetails(updateActions).getInvocations.size() shouldBe 1
    }

    "uses one snapshot for both targets of a combined edit" in {
      configureV1(List("target", "other"))
      val initialConfig = configAgent.get
      configureV1(List("target"), List("other"))
      val laterConfig = configAgent.get
      reset(configAgent)
      when(configAgent.get).thenReturn(initialConfig, laterConfig)

      status(submitV1(UpdateAndRemove(update, removal))) shouldBe OK
      verify(configAgent, times(1)).get
      mockingDetails(updateActions).getInvocations.size() shouldBe 2
    }

    "permits a V2 read with no collection targets without configuration" in {
      when(configAgent.get).thenReturn(None)
      when(collectionService.fetchCollectionsAndStoriesVisible(Nil))
        .thenReturn(Future.successful(Nil))

      val result = call(
        v2DiscardController.getCollections(),
        FakeRequest(POST, "/v2/collections")
          .withCookies(authCookie)
          .withJsonBody(Json.toJson(List.empty[CollectionSpec]))
      )

      status(result) shouldBe OK
      contentAsJson(result) shouldBe Json.arr()
    }

    "allows an authorized request after configuration becomes available" in {
      configureV1(List("target"))
      val availableConfig = configAgent.get
      reset(configAgent)
      when(configAgent.get).thenReturn(None, availableConfig)

      status(submitV1(Update(update))) shouldBe SERVICE_UNAVAILABLE
      mockingDetails(updateActions).getInvocations.size() shouldBe 0
      status(submitV1(Update(update))) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 1
      presses shouldBe List(PressCommand(Set("target"), draft = true))
    }
  }

  "discarding a collection draft" - {
    List(false, true).foreach { v2 =>
      val endpoint = if (v2) "v2Discard" else "discard"

      def submit(id: String) = {
        val action =
          if (v2) v2DiscardController.discardCollection(id)
          else controller.discardCollection(id)
        call(
          action,
          FakeRequest(POST, s"/collection/$endpoint/$id").withCookies(
            authCookie
          )
        )
      }

      def stubDiscard(stored: AtomicReference[Option[CollectionJson]]): Unit = {
        when(faciaApiIO.discardCollectionJson(anyString(), any(classOf[User])))
          .thenAnswer { invocation =>
            val user = invocation.getArgument[User](1)
            val discarded = stored
              .get()
              .flatMap(
                FaciaApi.prepareDiscardCollectionJson(user)
              )
            stored.set(discarded)
            Future.successful(discarded)
          }
        when(
          collectionService.fetchStoriesVisibleForCollection(
            anyString(),
            any(classOf[CollectionJson])
          )
        ).thenAnswer { invocation =>
          val id = invocation.getArgument[String](0)
          val collection = invocation.getArgument[CollectionJson](1)
          Future.successful(
            Some(CollectionAndStoriesResponse(id, collection, None))
          )
        }
      }

      def draftCollection: CollectionJson =
        CollectionJson(
          List(Trail("live", 0, Some("Editor"), None, None)),
          Some(List(Trail("draft", 0, Some("Editor"), None, None))),
          None,
          new DateTime(0),
          "Editor",
          email,
          None,
          None,
          None,
          None
        )

      List(false, true).foreach { breakingNews =>
        s"$endpoint denies ${if (breakingNews) "a breaking-news collection without breaking-news permission"
          else "a commercial collection without edit permission"} without side effects" in {
          val id = "target"
          if (breakingNews) {
            configureV1(List(id), breakingNewsIds = List(id))
          } else configureV1(Nil, List(id))

          val original = draftCollection
          val stored =
            new AtomicReference[Option[CollectionJson]](Some(original))
          stubDiscard(stored)
          val responseStatus = status(submit(id))

          (
            responseStatus,
            stored.get(),
            mockingDetails(faciaApiIO).getInvocations.size(),
            mockingDetails(updateActions).getInvocations.size(),
            presses,
            discardLogCount,
            mockingDetails(collectionService).getInvocations.size()
          ) shouldBe ((UNAUTHORIZED, Some(original), 0, 0, Nil, 0, 0))
        }
      }

      List(false, true).foreach { breakingNews =>
        s"$endpoint permits an authorized ${if (breakingNews) "breaking-news"
          else "editorial"} discard" in {
          val id = "target"
          configureV1(
            List(id),
            breakingNewsIds = if (breakingNews) List(id) else Nil
          )
          if (breakingNews) {
            when(
              permissions.hasPermission(Permissions.BreakingNewsAlert, email)
            )
              .thenReturn(true)
          }
          val original = draftCollection
          val stored =
            new AtomicReference[Option[CollectionJson]](Some(original))
          stubDiscard(stored)

          val result = submit(id)
          status(result) shouldBe OK
          stored.get().map(c => (c.live, c.draft)) shouldBe Some(
            (original.live, None)
          )
          presses shouldBe List(PressCommand(Set(id), draft = true))
          mockingDetails(updateActions).getInvocations.asScala.toList
            .map(_.getMethod.getName) shouldBe List("archiveDiscardBlock")
          discardLogCount shouldBe 1
          mockingDetails(collectionService).getInvocations.size() shouldBe
            (if (v2) 1 else 0)
          if (v2) {
            (contentAsJson(result) \ "id").as[String] shouldBe id
            (contentAsJson(result) \ "collection")
              .as[CollectionJson]
              .draft shouldBe None
          }
        }
      }

      s"$endpoint preserves its response for an authorized missing collection" in {
        val id = "missing"
        configureV1(List(id))
        val stored = new AtomicReference[Option[CollectionJson]](None)
        stubDiscard(stored)

        status(submit(id)) shouldBe (if (v2) NOT_FOUND else OK)
        stored.get() shouldBe None
        mockingDetails(updateActions).getInvocations.size() shouldBe 0
        presses shouldBe Nil
        discardLogCount shouldBe 0
        mockingDetails(collectionService).getInvocations.size() shouldBe 0
      }

      s"$endpoint denies an unauthorized missing collection before lookup" in {
        val id = "missing"
        configureV1(Nil, List(id))
        val stored = new AtomicReference[Option[CollectionJson]](None)
        stubDiscard(stored)

        status(submit(id)) shouldBe UNAUTHORIZED
        stored.get() shouldBe None
        mockingDetails(faciaApiIO).getInvocations.size() shouldBe 0
        mockingDetails(updateActions).getInvocations.size() shouldBe 0
        presses shouldBe Nil
        discardLogCount shouldBe 0
        mockingDetails(collectionService).getInvocations.size() shouldBe 0
      }
    }
  }

  "POST /treats" - {
    List(true, false).foreach { unauthorizedIsUpdate =>
      s"rejects the entire move when the unauthorized collection is ${if (unauthorizedIsUpdate) "the update"
        else "the removal"}" in {
        configureTreats(List("editorial"), List("commercial"))
        val updateId =
          if (unauthorizedIsUpdate) "commercial" else "editorial"
        val removeId =
          if (unauthorizedIsUpdate) "editorial" else "commercial"

        assertDeniedWithoutEffects(
          submitTreats(
            "editorial",
            UpdateAndRemove(
              edit(updateId, live = false, draft = false),
              edit(removeId, live = false, draft = false)
            )
          )
        )
      }
    }

    "allows an authorized move between different collections" in {
      configureTreats(List("first", "second"))
      val result = submitTreats(
        "first",
        UpdateAndRemove(
          edit("first", live = false, draft = false),
          edit("second", live = false, draft = false)
        )
      )

      status(result) shouldBe OK
      val writes = mockingDetails(updateActions).getInvocations.asScala.toList
        .map(invocation =>
          invocation.getMethod.getName -> invocation.getArgument[String](0)
        )
        .toSet
      writes shouldBe Set("updateTreats" -> "first", "removeTreats" -> "second")
      presses shouldBe List(PressCommand(Set("first", "second"), live = true))
    }

    "authorizes the actual targets rather than an unrelated URL collection" in {
      configureTreats(List("first", "second"), List("commercial"))
      val result = submitTreats(
        "commercial",
        UpdateAndRemove(
          edit("first", live = false, draft = false),
          edit("second", live = false, draft = false)
        )
      )

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 2
      presses shouldBe List(PressCommand(Set("first", "second"), live = true))
    }

    "allows an authorized move within one collection" in {
      configureTreats(List("collection"))
      val result = submitTreats(
        "collection",
        UpdateAndRemove(
          edit("collection", live = false, draft = false),
          edit("collection", live = false, draft = false)
        )
      )

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 2
      presses shouldBe List(PressCommand(Set("collection"), live = true))
    }

    List(true, false).foreach { isUpdate =>
      s"uses the URL collection for a standalone ${if (isUpdate) "update"
        else "removal"}" in {
        configureTreats(List("editorial"), List("commercial"))
        val body = edit("commercial", live = false, draft = false)
        val result =
          submitTreats(
            "editorial",
            if (isUpdate) Update(body) else Remove(body)
          )

        status(result) shouldBe OK
        val invocation =
          mockingDetails(updateActions).getInvocations.asScala.toList
        invocation.size shouldBe 1
        invocation.head.getArgument[String](0) shouldBe "editorial"
        presses shouldBe List(PressCommand(Set("editorial"), live = true))
      }

      s"rejects a standalone ${if (isUpdate) "update"
        else "removal"} when the URL collection is unauthorized" in {
        configureTreats(List("editorial"), List("commercial"))
        val body = edit("editorial", live = false, draft = false)

        assertDeniedWithoutEffects(
          submitTreats(
            "commercial",
            if (isUpdate) Update(body) else Remove(body)
          )
        )
      }
    }
  }

  "POST /edits" - {
    "rejects a live update from an editor without launch permission without side effects" in {
      val front = FrontJson(
        List("collection"),
        None,
        None,
        Some("Test front"),
        None,
        None,
        None,
        None,
        None,
        None,
        Some("editorial"),
        None,
        None,
        None
      )
      when(configAgent.get).thenReturn(
        Some(ConfigJson(Map("test" -> front), Map.empty))
      )

      val updatedCollection = CollectionJson(
        List(Trail("article", 0, Some("Test Editor"), None, None)),
        None,
        None,
        new DateTime(0),
        "Test Editor",
        email,
        None,
        None,
        None,
        None
      )
      when(
        updateActions.updateCollectionList(
          anyString(),
          any(classOf[UpdateList]),
          any(classOf[User])
        )
      ).thenReturn(Future.successful(Some(updatedCollection)))
      when(faciaPress.press(any(classOf[PressCommand])))
        .thenReturn(Future.successful(Nil))

      acl.testUser(
        Permissions.EditEditorialFronts,
        "facia-tool-allow-edit-editorial-fronts-for-all"
      )(email) shouldBe AccessGranted
      acl.testUser(
        Permissions.LaunchEditorialFronts,
        "facia-tool-allow-launch-editorial-fronts-for-all"
      )(email) shouldBe AccessDenied

      val update: UpdateMessage = Update(
        UpdateList(
          "collection",
          "article",
          None,
          None,
          None,
          live = true,
          draft = false
        )
      )
      val result = call(
        controller.collectionEdits(),
        FakeRequest(POST, "/edits")
          .withCookies(authCookie)
          .withJsonBody(Json.toJson(update))
      )

      val responseStatus = status(result)
      val presses = mockingDetails(faciaPress).getInvocations.asScala.toList
        .map(_.getArgument[PressCommand](0))

      (
        responseStatus,
        mockingDetails(updateActions).getInvocations.size(),
        mockingDetails(faciaApiIO).getInvocations.size(),
        mockingDetails(s3FrontsApi).getInvocations.size(),
        presses,
        mockingDetails(faciaPressTopic).getInvocations.size(),
        mockingDetails(structuredLogger).getInvocations.size()
      ) shouldBe ((UNAUTHORIZED, 0, 0, 0, Nil, 0, 0))
    }

    "rejects a live removal without launch permission and without side effects" in {
      configureV1(List("collection"))
      assertDeniedWithoutEffects(
        submitV1(Remove(edit("collection", live = true, draft = false)))
      )
    }

    "rejects both sides of a mixed operation before writing when its update targets live" in {
      configureV1(List("update", "remove"))
      assertDeniedWithoutEffects(
        submitV1(
          UpdateAndRemove(
            edit("update", live = true, draft = false),
            edit("remove", live = false, draft = true)
          )
        )
      )
    }

    "rejects both sides of a mixed operation before writing when its removal targets live" in {
      configureV1(List("update", "remove"))
      assertDeniedWithoutEffects(
        submitV1(
          UpdateAndRemove(
            edit("update", live = false, draft = true),
            edit("remove", live = true, draft = false)
          )
        )
      )
    }

    List(true, false).foreach { editorialIsUpdate =>
      s"rejects both live targets when editorial is ${if (editorialIsUpdate) "the update"
        else "the removal"} and only commercial launch is granted" in {
        configureV1(List("editorial"), List("commercial"))
        when(
          permissions.hasPermission(Permissions.LaunchCommercialFronts, email)
        ).thenReturn(true)
        val updateId = if (editorialIsUpdate) "editorial" else "commercial"
        val removeId = if (editorialIsUpdate) "commercial" else "editorial"
        assertDeniedWithoutEffects(
          submitV1(
            UpdateAndRemove(
              edit(updateId, live = true, draft = false),
              edit(removeId, live = true, draft = false)
            )
          )
        )
      }
    }

    "rejects a mixed operation on the same collection before writing" in {
      configureV1(List("collection"))
      assertDeniedWithoutEffects(
        submitV1(
          UpdateAndRemove(
            edit("collection", live = false, draft = true),
            edit("collection", live = true, draft = false)
          )
        )
      )
    }

    "rejects live edits if front configuration is unavailable" in {
      configureV1(List("collection"))
      when(configAgent.get).thenReturn(None)
      val result =
        submitV1(Update(edit("collection", live = true, draft = false)))
      status(result) shouldBe SERVICE_UNAVAILABLE
      mockingDetails(updateActions).getInvocations.size() shouldBe 0
      presses shouldBe Nil
      mockingDetails(structuredLogger).getInvocations.size() shouldBe 0
    }

    "rejects draft edits without side effects if front configuration is unavailable" in {
      configureV1(Nil, List("commercial"))
      acl.testUser(
        Permissions.LaunchCommercialFronts,
        "facia-tool-allow-launch-commercial-fronts-for-all"
      )(email) shouldBe AccessDenied
      when(configAgent.get).thenReturn(None)
      val result =
        submitV1(Update(edit("commercial", live = false, draft = true)))

      (
        status(result),
        mockingDetails(updateActions).getInvocations.size(),
        mockingDetails(faciaApiIO).getInvocations.size(),
        mockingDetails(s3FrontsApi).getInvocations.size(),
        presses,
        mockingDetails(faciaPressTopic).getInvocations.size(),
        mockingDetails(structuredLogger).getInvocations.size()
      ) shouldBe ((SERVICE_UNAVAILABLE, 0, 0, 0, Nil, 0, 0))
    }

    "allows draft edits without launch permission" in {
      configureV1(List("collection"))
      val result =
        submitV1(Update(edit("collection", live = false, draft = true)))

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 1
      presses shouldBe List(PressCommand(Set("collection"), draft = true))
    }

    "allows live edits with launch permission" in {
      configureV1(List("collection"))
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)
      val result =
        submitV1(Update(edit("collection", live = true, draft = false)))

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 1
      presses shouldBe List(PressCommand(Set("collection"), live = true))
    }

    "allows live removals with launch permission" in {
      configureV1(List("collection"))
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)
      val result =
        submitV1(Remove(edit("collection", live = true, draft = false)))

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 1
      presses shouldBe List(PressCommand(Set("collection"), live = true))
    }

    "allows both live targets when the user has launch permission for each" in {
      configureV1(List("editorial"), List("commercial"))
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)
      when(permissions.hasPermission(Permissions.LaunchCommercialFronts, email))
        .thenReturn(true)
      val result = submitV1(
        UpdateAndRemove(
          edit("editorial", live = true, draft = false),
          edit("commercial", live = true, draft = false)
        )
      )

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 2
      presses shouldBe List(
        PressCommand(Set("editorial", "commercial"), live = true)
      )
    }

    "presses draft as well when a live edit has no separate draft" in {
      configureV1(List("collection"))
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)
      val collection = CollectionJson(
        List(Trail("article", 0, Some("Test Editor"), None, None)),
        None,
        None,
        new DateTime(0),
        "Test Editor",
        email,
        None,
        None,
        None,
        None
      )
      when(
        updateActions.updateCollectionList(
          anyString(),
          any(classOf[UpdateList]),
          any(classOf[User])
        )
      ).thenReturn(Future.successful(Some(collection)))

      val result =
        submitV1(Update(edit("collection", live = true, draft = false)))
      status(result) shouldBe OK
      presses shouldBe List(
        PressCommand(Set("collection"), live = true, draft = true)
      )
    }

    "allows a mixed operation with launch permission only for its live target and presses each stage correctly" in {
      configureV1(List("draft"), List("live"))
      when(permissions.hasPermission(Permissions.LaunchCommercialFronts, email))
        .thenReturn(true)
      val result = submitV1(
        UpdateAndRemove(
          edit("draft", live = false, draft = true),
          edit("live", live = true, draft = false)
        )
      )

      status(result) shouldBe OK
      mockingDetails(updateActions).getInvocations.size() shouldBe 2
      val pressTargets = presses.flatMap { command =>
        command.collectionIds.toList.flatMap { id =>
          List(
            Option.when(command.live)(id -> "live"),
            Option.when(command.draft)(id -> "draft")
          ).flatten
        }
      }.toSet
      pressTargets shouldBe Set("draft" -> "draft", "live" -> "live")
    }

    "allows a live update and draft removal with launch permission for the update" in {
      configureV1(List("draft"), List("live"))
      when(permissions.hasPermission(Permissions.LaunchCommercialFronts, email))
        .thenReturn(true)
      val result = submitV1(
        UpdateAndRemove(
          edit("live", live = true, draft = false),
          edit("draft", live = false, draft = true)
        )
      )

      status(result) shouldBe OK
      presses.toSet shouldBe Set(
        PressCommand(Set("live"), live = true),
        PressCommand(Set("draft"), draft = true)
      )
    }

    "presses the draft of a live target without a separate draft in a combined edit" in {
      configureV1(List("draft"), List("live"))
      when(permissions.hasPermission(Permissions.LaunchCommercialFronts, email))
        .thenReturn(true)
      val collection = CollectionJson(
        List(Trail("article", 0, Some("Test Editor"), None, None)),
        None,
        None,
        new DateTime(0),
        "Test Editor",
        email,
        None,
        None,
        None,
        None
      )
      when(
        updateActions.updateCollectionList(
          anyString(),
          any(classOf[UpdateList]),
          any(classOf[User])
        )
      ).thenReturn(Future.successful(Some(collection)))
      val result = submitV1(
        UpdateAndRemove(
          edit("live", live = true, draft = false),
          edit("draft", live = false, draft = true)
        )
      )

      status(result) shouldBe OK
      presses.toSet shouldBe Set(
        PressCommand(Set("live"), live = true, draft = true),
        PressCommand(Set("draft"), draft = true)
      )
    }

    "does not press a live target that was not updated" in {
      configureV1(List("draft", "live"))
      when(permissions.hasPermission(Permissions.LaunchEditorialFronts, email))
        .thenReturn(true)
      when(
        updateActions.updateCollectionList(
          anyString(),
          any(classOf[UpdateList]),
          any(classOf[User])
        )
      ).thenReturn(Future.successful(None))
      val result = submitV1(
        UpdateAndRemove(
          edit("live", live = true, draft = false),
          edit("draft", live = false, draft = true)
        )
      )

      status(result) shouldBe OK
      presses shouldBe List(PressCommand(Set("draft"), draft = true))
    }
  }

  "POST /v2Edits" - {
    "preserves server-side live content while saving a draft edit" in {
      val front = FrontJson(
        List("collection"),
        None,
        None,
        Some("Test front"),
        None,
        None,
        None,
        None,
        None,
        None,
        Some("editorial"),
        None,
        None,
        None
      )
      when(configAgent.get).thenReturn(
        Some(ConfigJson(Map("test" -> front), Map.empty))
      )
      when(configAgent.getConfig("collection")).thenReturn(None)

      val live = List(Trail("published-article", 0, Some("Editor"), None, None))
      val draft = List(Trail("draft-article", 0, Some("Editor"), None, None))
      val tamperedLive = List(
        Trail("unapproved-article", 0, Some("Editor"), None, None)
      )
      val stored = new AtomicReference(
        CollectionJson(
          live,
          None,
          None,
          new DateTime(0),
          "Editor",
          email,
          None,
          None,
          None,
          None
        )
      )
      val submitted =
        stored.get().copy(live = tamperedLive, draft = Some(draft))
      val v2Api = mock[FaciaApiIO]
      val collectionService = mock[CollectionService]
      val v2Press = mock[FaciaPress]
      val v2Logger = mock[StructuredLogger]
      val frontsApi = mock[FrontsApi]
      when(v2Api.getCollectionJson(anyString()))
        .thenAnswer(_ => Future.successful(Some(stored.get())))
      when(collectionService.fetchCollection(anyString()))
        .thenAnswer(_ => Future.successful(Some(stored.get())))
      when(v2Api.putCollectionJson(anyString(), any(classOf[CollectionJson])))
        .thenAnswer { invocation =>
          val collection = invocation.getArgument[CollectionJson](1)
          stored.set(collection)
          collection
        }
      when(v2Press.press(any(classOf[PressCommand])))
        .thenReturn(Future.successful(Nil))

      val v2Controller = new FaciaToolV2Controller(
        acl,
        v2Logger,
        v2Press,
        new UpdateActions(
          v2Api,
          frontsApi,
          components.config,
          configAgent,
          v2Logger
        ),
        configAgent,
        collectionService,
        v2Api,
        components
      )(components.executionContext)

      acl.testUser(
        Permissions.LaunchEditorialFronts,
        "facia-tool-allow-launch-editorial-fronts-for-all"
      )(email) shouldBe AccessDenied

      val result = call(
        v2Controller.collectionEdits(),
        FakeRequest(POST, "/v2Edits")
          .withCookies(authCookie)
          .withJsonBody(Json.toJson(V2Update("collection", submitted)))
      )

      status(result) shouldBe OK
      (stored.get().live, stored.get().draft) shouldBe ((live, Some(draft)))
    }
  }

  override protected def afterAll(): Unit =
    try Await.result(components.application.stop(), 10.seconds)
    finally super.afterAll()
}
