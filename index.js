const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
// // firebase token
// const admin = require("firebase-admin");

// Load environment variables
dotenv.config();

const stripe = require("stripe")(process.env.PAYMENT_GATEWAY_KEY);

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// firebase token
// const serviceAccount = require("./firebase-admin-key.json");
// admin.initializeApp({
//   credential: admin.credential.cert(serviceAccount),
// });

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.zdrdzae.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const classCollection = client
      .db("edu-nest-server")
      .collection("allClasses");
    const usersCollection = client.db("edu-nest-server").collection("users");
    const teacherRequestCollection = client
      .db("edu-nest-server")
      .collection("teacherRequests");
    const paymentCollection = client
      .db("edu-nest-server")
      .collection("payment");
    const assignmentCollection = client
      .db("edu-nest-server")
      .collection("assignment");
    const assignmentSubmissions = client
      .db("edu-nest-server")
      .collection("assignmentSubmissions");
    const feedbackCollection = client
      .db("edu-nest-server")
      .collection("feedback");

    // custom middlewares
    // const verifyFBToken = async (req, res, next) => {
    //   const authHeader = req.headers.authorization;
    //   if (!authHeader) {
    //     return res.status(401).send({ message: "unauthorized access" });
    //   }
    //   const token = authHeader.split(" ")[1];
    //   if (!token) {
    //     return res.status(401).send({ message: "unauthorized access" });
    //   }
    //   // console.log("header in middleware ", req.headers);

    //   // verify the token
    //   try {
    //     const decoded = await admin.auth().verifyIdToken(token);
    //     req.decoded = decoded;
    //     next();
    //   } catch (error) {
    //     return res.status(403).send({ message: "Forbidden access" });
    //   }
    // };

    // all class collection
    // POST: Add a new class
    app.post("/classes", async (req, res) => {
      const newClass = req.body;
      const result = await classCollection.insertOne(newClass);
      res.send(result);
    });

    //  1. Get ALL classes (for Admin)
    app.get("/classes", async (req, res) => {
      // console.log("headers in payments", req.headers);
      try {
        const classes = await classCollection
          .find()
          .sort({ _id: -1 }) // Sort by most recent first
          .toArray();
        res.send(classes);
      } catch (error) {
        res.status(500).json({ message: "Internal Server Error" });
      }
    });

    // single get data for class
    app.get("/classes/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await classCollection.findOne(query);
      res.send(result);
    });

    app.put("/classes/:id", async (req, res) => {
      const classId = req.params.id;
      const updatedData = req.body;

      try {
        const filter = { _id: new ObjectId(classId) };
        const updateDoc = {
          $set: {
            title: updatedData.title,
            description: updatedData.description,
            price: updatedData.price,
            status: updatedData.status, // usually 'pending' on teacher update
          },
        };

        const result = await classCollection.updateOne(filter, updateDoc);
        res.send(result);
      } catch (error) {
        res.status(500).send({ error: "Failed to update class" });
      }
    });
    // PATCH: Update class status (approve or reject)
    app.patch("/classes/:id", async (req, res) => {
      const { id } = req.params;
      const { status } = req.body;

      try {
        const result = await classCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status } }
        );
        res.send(result);
      } catch (err) {
        console.error("Error updating class status:", err);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //  2. Get classes by instructor email (for Teacher)
    app.get("/classesByEmail", async (req, res) => {
      try {
        const email = req.query.email;

        if (!email) {
          return res.status(400).json({ message: "Email is required" });
        }

        const result = await classCollection
          .find({
            instructorEmail: email,
          })
          .toArray();
        // console.log(req.headers);
        res.send(result);
      } catch (error) {
        // console.error("Error fetching instructor classes:", error);
        res.status(500).json({ message: "Internal Server Error" });
      }
    });

    // DELETE a class
    app.delete("/classes/:id", async (req, res) => {
      const { id } = req.params;
      try {
        const result = await classCollection.deleteOne({
          _id: new ObjectId(id),
        });
        res
          .status(result.deletedCount ? 200 : 404)
          .json({ message: result.deletedCount ? "Deleted" : "Not found" });
      } catch (err) {
        res.status(500).json({ message: "Error deleting", error: err });
      }
    });

    // get adminDashboard for home dashboard
    app.get("/admin-dashboard-stats", async (req, res) => {
      try {
        const totalUsers = await usersCollection.countDocuments();
        const totalTeachers = await usersCollection.countDocuments({
          role: "teacher",
        });
        const totalStudents = await usersCollection.countDocuments({
          role: "student",
        });

        const pendingTeacherRequests =
          await teacherRequestCollection.countDocuments({ status: "pending" });

        const totalClasses = await classCollection.countDocuments();
        const approvedClasses = await classCollection.countDocuments({
          status: "approved",
        });

        const totalAssignments = await assignmentCollection.countDocuments();
        const totalSubmissions = await assignmentSubmissions.countDocuments();

        const totalFeedbacks = await feedbackCollection.countDocuments();

        res.json({
          totalUsers,
          totalTeachers,
          totalStudents,
          pendingTeacherRequests,
          totalClasses,
          approvedClasses,
          totalAssignments,
          totalSubmissions,
          totalFeedbacks,
        });
      } catch (error) {
        // console.error("Error fetching admin dashboard stats:", error);
        res
          .status(500)
          .json({ message: "Failed to load admin dashboard stats." });
      }
    });

    //  GET /teacher-dashboard-stats/:email for home dashboard
    app.get("/teacher-dashboard-stats/:email", async (req, res) => {
      const email = req.params.email;

      const totalClasses = await classCollection.countDocuments({
        instructorEmail: email,
      });
      const classes = await classCollection
        .find({ instructorEmail: email })
        .toArray();
      const classIds = classes.map((cls) => cls._id.toString());

      const totalEnrollment = classes.reduce(
        (sum, cls) => sum + (cls.totalEnrollment || 0),
        0
      );
      const totalAssignments = await assignmentCollection.countDocuments({
        teacherEmail: email,
      });
      const totalSubmissions = await assignmentSubmissions.countDocuments({
        assignmentId: { $in: classIds },
      });
      const totalFeedback = await feedbackCollection.countDocuments({
        classId: { $in: classIds },
      });

      res.send({
        totalClasses,
        totalEnrollment,
        totalAssignments,
        totalSubmissions,
        totalFeedback,
      });
    });

    // Add this to your Express route file
    app.get("/student-dashboard-stats", async (req, res) => {
      const email = req.query.email;
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      try {
        const enrolledCount = await paymentCollection.countDocuments({ email });
        const submittedCount = await assignmentSubmissions.countDocuments({
          email,
        });
        const feedbackCount = await feedbackCollection.countDocuments({
          email,
        });

        res.send({ enrolledCount, submittedCount, feedbackCount });
      } catch (err) {
        res
          .status(500)
          .json({ message: "Failed to fetch stats", error: err.message });
      }
    });

    // Get popular classes based on enrollment (top 6)

    app.get("/popular-classes", async (req, res) => {
      try {
        const popular = await classCollection
          .find({ status: "approved" }) //  Only approved classes
          .sort({ totalEnrollment: -1 }) //  CHANGED: was `enrolled` -> now using `totalEnrollment`
          .limit(6)
          .toArray();

        res.send(popular);
      } catch (err) {
        // console.error("❌ Failed to fetch popular classes:", err);
        res.status(500).send({ message: "Server Error" });
      }
    });

    // all teacher request section

    //  Post a new teacher request
    app.post("/teacherRequests", async (req, res) => {
      const data = req.body;
      const result = await teacherRequestCollection.insertOne(data);
      res.send(result);
    });

    //  Get all teacher requests
    app.get("/teacherRequests", async (req, res) => {
      try {
        const result = await teacherRequestCollection
          .find()
          .sort({ _id: -1 }) //  Sort by latest first
          .toArray();
        res.send(result);
      } catch (err) {
        // console.error("Failed to fetch teacher requests:", err);
        res.status(500).send({ message: "Server Error" });
      }
    });

    //  Get existing request by email
    app.get("/teacherRequests", async (req, res) => {
      const email = req.query.email;
      if (!email) return res.status(400).send({ message: "Email required" });

      const request = await teacherRequestCollection.find({ email }).toArray();
      res.send(request);
    });

    //  PATCH teacher request and update user role
    app.patch("/teacherRequests/:id", async (req, res) => {
      const { id } = req.params;
      const { status } = req.body;

      try {
        // Update request status
        const result = await teacherRequestCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status } }
        );

        // Find request to get email
        const request = await teacherRequestCollection.findOne({
          _id: new ObjectId(id),
        });

        // If approved, update user role to 'teacher'
        if (status === "accepted" && request?.email) {
          await usersCollection.updateOne(
            { email: request.email },
            { $set: { role: "teacher" } }
          );
        }

        res.send(result);
      } catch (error) {
        // console.error("❌ Failed to update request:", error);
        res.status(500).send({ error: "Server error" });
      }
    });

    // //  Update a rejected request
    // app.put("/teacherRequests/:id", async (req, res) => {
    //   const id = req.params.id;
    //   const updatedData = req.body;

    //   const result = await teacherRequestCollection.updateOne(
    //     { _id: new ObjectId(id) },
    //     { $set: updatedData }
    //   );
    //   res.send(result);
    // });

    // all admin collection

    // make admin

    // PATCH Toggle Admin Role API
    app.patch("/users/toggle-admin/:id", async (req, res) => {
      const id = req.params.id;
      try {
        const user = await usersCollection.findOne({ _id: new ObjectId(id) });

        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        // Toggle logic: if admin -> make student, if not admin -> make admin
        const newRole = user.role === "admin" ? "student" : "admin";

        const result = await usersCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { role: newRole } }
        );

        res.send({ modifiedCount: result.modifiedCount, newRole });
      } catch (error) {
        // console.error("❌ Failed to toggle user role:", error);
        res.status(500).json({ message: "Server error" });
      }
    });

    // all user collection section

    // user collection data
    app.post("/users", async (req, res) => {
      const user = req.body;
      const query = { email: user.email };

      const existingUser = await usersCollection.findOne(query);
      if (existingUser) {
        return res.status(200).send({ message: "User already exists" });
      }

      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    // GET all users
    app.get("/users", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();
        res.send(users);
      } catch (error) {
        // console.error("❌ Failed to fetch users:", error);
        res.status(500).send({ message: "Server Error" });
      }
    });

    // GET: Get user role by email
    app.get("/users/:email/role", async (req, res) => {
      try {
        const email = req.params.email;

        if (!email) {
          return res.status(400).send({ message: "Email is required" });
        }

        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res.status(404).send({ message: "User not found" });
        }

        res.send({ role: user.role || "user" });
      } catch (error) {
        // console.error("Error getting user role:", error);
        res.status(500).send({ message: "Failed to get role" });
      }
    });

    // all profile

    // GET user by email
    app.get("/users/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email });
      res.send(user);
    });

    // payment

    //  ADD THIS ROUTE after your existing routes inside run()
    app.post("/payment-success", async (req, res) => {
      const {
        classId,
        transactionId,
        amount,
        userEmail,
        userName,
        date,
        status,
      } = req.body;

      try {
        const paymentDoc = {
          classId: new ObjectId(classId),
          transactionId,
          amount,
          userEmail,
          userName,
          date: new Date(date),
          status,
        };

        //  1. Save payment history
        await paymentCollection.insertOne(paymentDoc);

        //  2. Update class enrollment
        const result = await classCollection.updateOne(
          { _id: new ObjectId(classId) },
          { $inc: { totalEnrollment: 1 } }
        );

        res
          .status(200)
          .json({ message: "Payment recorded and class updated." });
      } catch (err) {
        // console.error("Payment success handler failed:", err);
        res.status(500).json({ message: "Failed to process payment success." });
      }
    });

    //  Get payment history for user (descending)
    app.get("/payments/user/:email", async (req, res) => {
      const { email } = req.params;
      try {
        const payments = await paymentCollection
          .find({ userEmail: email })
          .sort({ date: -1 })
          .toArray();
        res.send(payments);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch user payments" });
      }
    });

    //  Get all payment history for admin (descending)
    app.get("/payments", async (req, res) => {
      try {
        const payments = await paymentCollection
          .find()
          .sort({ date: -1 })
          .toArray();
        res.send(payments);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch all payments" });
      }
    });

    // enroll class
    app.get("/enrolled-classes/:email", async (req, res) => {
      const userEmail = req.params.email;

      try {
        // 1. Find all successful payments by this user
        const paidEnrollments = await paymentCollection
          .find({ userEmail, status: "paid" })
          .toArray();

        const classIds = paidEnrollments.map(
          (entry) => new ObjectId(entry.classId)
        );

        // Fetch corresponding class details
        const enrolledClasses = await classCollection
          .find({ _id: { $in: classIds } })
          .toArray();

        // 3. Attach instructor name and classId
        const finalResult = enrolledClasses.map((item) => {
          const paymentInfo = paidEnrollments.find(
            (p) => p.classId.toString() === item._id.toString()
          );
          return {
            ...item,
            classId: item._id,
            instructorName: item.instructorName || item.name || "N/A", //  fixed: uses correct instructor name field
          };
        });

        res.status(200).json(finalResult);
      } catch (err) {
        // console.error("Failed to fetch enrolled classes:", err);
        res.status(500).json({ message: "Internal server error." });
      }
    });

    // assignment part
    //  Create Assignment
    app.post("/assignments", async (req, res) => {
      const assignment = req.body;
      try {
        const result = await assignmentCollection.insertOne(assignment);
        res.send(result);
      } catch (error) {
        res.status(500).send({ error: "Failed to create assignment" });
      }
    });

    //  Get Assignments by Class ID
    app.get("/assignments/class/:classId", async (req, res) => {
      const { classId } = req.params;
      try {
        const assignments = await assignmentCollection
          .find({ classId })
          .toArray();
        res.send(assignments);
      } catch (error) {
        res.status(500).send({ error: "Failed to fetch assignments" });
      }
    });

    //  Assignment Submission
    app.post("/assignment-submissions", async (req, res) => {
      try {
        const { assignmentId, userEmail, submission, submittedAt } = req.body;

        const result = await client
          .db("edu-nest-server")
          .collection("assignmentSubmissions")
          .insertOne({
            assignmentId,
            userEmail,
            submission,
            submittedAt: new Date(submittedAt),
          });

        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to submit assignment", error });
      }
    });

    //  Increment submission count for assignment
    app.patch("/assignments/increment/:id", async (req, res) => {
      try {
        const { id } = req.params;

        const result = await client
          .db("edu-nest-server")
          .collection("assignment")
          .updateOne(
            { _id: new ObjectId(id) },
            { $inc: { submissionCount: 1 } }
          );

        res.send(result);
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to increment submission count", error });
      }
    });

    // ##########
    app.get("/assignment-submissions/count/:assignmentId", async (req, res) => {
      const { assignmentId } = req.params;

      try {
        const count = await assignmentSubmissions
          .aggregate([
            {
              $match: {
                assignmentId: assignmentId,
              },
            },
            {
              $group: {
                _id: "$userEmail", // group by userEmail to ensure unique user
              },
            },
            {
              $count: "total", // count number of unique users
            },
          ])
          .toArray();

        const total = count.length > 0 ? count[0].total : 0;

        res.send({ count: total });
      } catch (error) {
        // console.error("Error counting submissions:", error);
        res.status(500).send({ error: "Failed to count submissions" });
      }
    });

    app.get("/classes/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const classDoc = await client
          .db("edu-nest-server")
          .collection("AllClasses")
          .findOne({ _id: new ObjectId(id) });

        if (!classDoc) {
          return res.status(404).send({ error: "Class not found" });
        }

        res.send(classDoc);
      } catch (error) {
        // console.error("Error fetching class info:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });
    // #####################

    //  Teaching Evaluation Feedback
    app.post("/feedback", async (req, res) => {
      try {
        const {
          classId,
          classTitle, //  new field
          studentEmail,
          studentImage, //  user image
          description,
          rating,
          submittedAt,
        } = req.body;

        const result = await client
          .db("edu-nest-server")
          .collection("feedback")
          .insertOne({
            classId,
            classTitle, //  save class title here
            studentEmail,
            studentImage, //  save user image here
            description,
            rating,
            submittedAt: new Date(submittedAt),
          });

        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to submit feedback", error });
      }
    });

    // GET all feedbacks (latest first)
    app.get("/feedback", async (req, res) => {
      try {
        const feedbacks = await feedbackCollection
          .find()
          .sort({ submittedAt: -1 }) // sort by latest
          .toArray();
        res.send(feedbacks);
      } catch (error) {
        // console.error("Error fetching feedbacks:", error);
        res.status(500).send({ message: "Failed to fetch feedbacks" });
      }
    });

    // Backend route to get site stats

    app.get("/site-stats", async (req, res) => {
      try {
        const totalUsers = await usersCollection.estimatedDocumentCount();
        const totalClasses = await classCollection.estimatedDocumentCount();

        // Count total number of enrollment documents (each one = 1 enrollment)
        const totalEnrollments =
          await paymentCollection.estimatedDocumentCount();

        res.json({
          totalUsers,
          totalClasses,
          totalEnrollments,
        });
      } catch (error) {
        // console.error("Error fetching stats:", error);
        res.status(500).json({ message: "Server error" });
      }
    });

    app.post("/create-payment-intent", async (req, res) => {
      const amountInCents = req.body.amountInCents;
      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: amountInCents, // Amount in cents
          currency: "usd",
          payment_method_types: ["card"],
        });

        res.json({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}

run().catch(console.dir);

// Simple test route
app.get("/", (req, res) => {
  res.send("EduManage Server is running!");
});

// Start server
app.listen(port, () => {
  // console.log(`Server is running on port ${port}`);
});
